"""Pytest configuration for account service tests."""
import pytest
from app import app

@pytest.fixture
def client():
    """Create a test client for the Flask app."""
    app.config['TESTING'] = True
    
    with app.test_client() as test_client:
        with app.app_context():
            # Database is already initialized via migrations and seeds
            # in the docker-compose setup, so we just yield the client
            yield test_client