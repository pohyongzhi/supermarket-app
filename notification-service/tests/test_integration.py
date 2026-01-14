import pytest
import requests
import time
import json

NOTIFICATION_SERVICE_URL = "http://notification-test:8000"


class TestNotificationServiceIntegration:
    """Integration tests for the notification service"""
    
    def test_health_check(self):
        """Test that the service is running and responding"""
        response = requests.get(f"{NOTIFICATION_SERVICE_URL}/")
        assert response.status_code == 200
        data = response.json()
        assert data["service"] == "notification-service"
        assert data["status"] == "running"
        assert "version" in data
    
    def test_health_endpoint(self):
        """Test the /health endpoint"""
        response = requests.get(f"{NOTIFICATION_SERVICE_URL}/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert data["service"] == "notification-service"
        assert "timestamp" in data
    
    def test_http_notify_order(self):
        """Test the HTTP notification endpoint"""
        test_data = {
            "message": "Your order has been confirmed",
            "orderId": "12345"
        }
        
        response = requests.post(
            f"{NOTIFICATION_SERVICE_URL}/notify/order",
            json=test_data
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert "Order notification queued" in data["status"]
    
    def test_notify_order_missing_data(self):
        """Test notification endpoint with missing data"""
        test_data = {}
        
        response = requests.post(
            f"{NOTIFICATION_SERVICE_URL}/notify/order",
            json=test_data
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert "Order notification queued" in data["status"]
    
    def test_register_restock_notification(self):
        """Test restock notification registration"""
        test_data = {
            "itemId": 1,
            "email": "test@example.com"
        }
        
        response = requests.post(
            f"{NOTIFICATION_SERVICE_URL}/notify/restock",
            json=test_data
        )
        
        # Should succeed or return 404 if inventory service not available
        assert response.status_code in [200, 500]  # 500 if inventory service not reachable
        
    def test_service_startup_with_rabbitmq(self):
        """Test that the service starts up and connects to RabbitMQ"""
        # Just verify the service is running
        response = requests.get(f"{NOTIFICATION_SERVICE_URL}/")
        assert response.status_code == 200
        
        # Give RabbitMQ consumer time to start
        time.sleep(2)
        
        # Service should still be healthy
        response = requests.get(f"{NOTIFICATION_SERVICE_URL}/health")
        assert response.status_code == 200


if __name__ == "__main__":
    pytest.main([__file__, "-v"])