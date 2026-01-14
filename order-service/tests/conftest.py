import os
import sys
import pytest
from fastapi.testclient import TestClient
import mongomock

# Add src to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))

# Mock MongoDB before importing main
@pytest.fixture(scope="session", autouse=True)
def mock_mongo():
    """Mock MongoDB for all tests"""
    import src.main as main_module
    
    # Replace the real MongoDB client with mongomock
    main_module.client = mongomock.MongoClient()
    main_module.db = main_module.client["orders"]
    main_module.orders_collection = main_module.db["orders"]
    
    # Call create_indexes to set up indexes (will be silently ignored by mongomock if not supported)
    main_module.create_indexes()
    
    yield main_module


@pytest.fixture
def client(mock_mongo):
    """Create a test client"""
    from src.main import app
    
    # Clear the database before each test
    mock_mongo.orders_collection.delete_many({})
    
    return TestClient(app)


@pytest.fixture
def sample_order_data():
    """Sample order data for testing"""
    return {
        "userId": "user123",
        "items": [
            {
                "itemId": 1,
                "itemName": "Coca Cola",
                "quantity": 2,
                "price": 2.50
            },
            {
                "itemId": 2,
                "itemName": "Sprite",
                "quantity": 1,
                "price": 2.00
            }
        ],
        "totalAmount": 7.00
    }

