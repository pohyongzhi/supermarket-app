import pytest
import mongomock
from fastapi.testclient import TestClient
from unittest.mock import patch, MagicMock


@pytest.fixture
def client():
    # --- Mock MongoDB ---
    # Create an in-memory MongoDB client
    mock_client = mongomock.MongoClient()

    # Access a test database and collection
    db = mock_client["inventory"]
    items_collection = db["items"]
    counters_collection = db["counters"]

    # Initialize the counter
    counters_collection.insert_one({"_id": "itemId", "seq": 0})

    # Insert test documents
    test_items = [
        {"itemId": 1, "itemName": "Coke", "quantity": 10, "reserve": 0, "price": 2.2, "imageUrl": "http://imageurl1"},
        {"itemId": 2, "itemName": "Sprite", "quantity": 11, "reserve": 0, "price": 4.4, "imageUrl": "http://imageurl2"},
        {"itemId": 3, "itemName": "Pepsi", "quantity": 5, "reserve": 0, "price": 6.6, "imageUrl": "http://imageurl3"}
    ]
    items_collection.insert_many(test_items)
    
    # Update counter to reflect inserted items
    counters_collection.update_one(
        {"_id": "itemId"},
        {"$set": {"seq": 3}}
    )

    # --- Mock MinIO client
    mock_minio_client = MagicMock()
    mock_minio_client.bucket_exists.return_value = True
    mock_minio_client.make_bucket.return_value = None
    mock_minio_client.put_object.return_value = None
    mock_minio_client.remove_object.return_value = None

    # Mock presigned_get_object to return a fake URL
    mock_minio_client.presigned_get_object.side_effect = lambda bucket, name: f"http://mock-minio/{name}"

    # Patch MongoDB and MinIO
    with patch('pymongo.MongoClient', return_value=mock_client):
        with patch('minio.Minio', return_value=mock_minio_client):
            
            # # Now import and create the app
            # from src.main import app
            
            # # Create test client
            # test_client = TestClient(app)
            # yield test_client

            # Import app fresh (note: this might still be cached by Python)
            import src.main
            from importlib import reload
            reload(src.main)  # Force reload to get fresh app instance
            
            from src.main import app
            
            test_client = TestClient(app)
            yield test_client
