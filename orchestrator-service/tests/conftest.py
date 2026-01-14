import pytest
from unittest.mock import Mock, patch
from fastapi.testclient import TestClient


@pytest.fixture
def client():
    """FastAPI test client"""
    from src.main import app
    return TestClient(app)


@pytest.fixture
def mock_requests():
    """Mock requests library for HTTP calls"""
    with patch('src.tasks.requests') as mock_req:
        yield mock_req


@pytest.fixture
def sample_cart_items():
    """Sample cart items for testing"""
    return [
        {"itemId": "1", "quantity": 2},
        {"itemId": "2", "quantity": 1}
    ]


@pytest.fixture
def sample_workflow_input():
    """Sample workflow input"""
    return {
        "userId": "user123",
        "totalAmount": 25.50,
        "paymentMethod": "card",
        "paymentMethodId": "pm_test_123"
    }


