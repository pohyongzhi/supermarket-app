import pytest
import json
from unittest.mock import Mock, MagicMock, patch, mock_open


class TestOrchestratorService:
    """Integration tests for the orchestrator service"""
    
    def test_health_check(self, client):
        """Test that the service is running and responding"""
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert data["service"] == "orchestrator-service"
        assert "timestamp" in data
    
    def test_root_endpoint(self, client):
        """Test the root endpoint"""
        response = client.get("/")
        assert response.status_code == 200
        data = response.json()
        assert data["service"] == "orchestrator-service"
        assert data["status"] == "running"
        assert data["version"] == "1.0.0"


class TestCheckoutWorkflow:
    """Tests for checkout workflow endpoint"""
    
    @patch('src.main.get_cart')
    @patch('src.main.reserve_inventory')
    @patch('src.main.create_order')
    @patch('src.main.create_payment')
    @patch('src.main.clear_cart')
    def test_checkout_success(
        self, mock_clear, 
        mock_create_payment, mock_create_order, mock_reserve, 
        mock_get_cart, client
    ):
        """Test successful checkout workflow"""
        mock_get_cart.return_value = {
            'success': True,
            'items': [
                {
                    'itemId': 1, 
                    'quantity': 2, 
                    'unitPrice': 10.0, 
                    'itemName': 'Item 1',
                    'lineTotal': 20.0
                }
            ],
            'totalAmount': 20.0
        }
        mock_clear.return_value = {'success': True}
        mock_reserve.return_value = {'success': True}
        mock_create_order.return_value = {
            'success': True,
            'data': {'orderId': 'order123'}
        }
        mock_create_payment.return_value = {
            'success': True,
            'data': {
                'paymentId': 'payment123',
                'checkoutUrl': 'https://checkout.stripe.com/test123'
            }
        }
        
        response = client.post("/checkout", json={
            "userId": "user123"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "pending_payment"
        assert data["orderId"] == "order123"
        assert "stripeCheckoutUrl" in data
        assert "workflowId" in data
    
    @patch('src.main.get_cart')
    @patch('src.main.clear_cart')
    @patch('src.main.reserve_inventory')
    @patch('src.main.release_inventory')
    def test_checkout_inventory_reservation_fails(
        self, mock_release, mock_reserve, mock_clear, mock_get_cart, client
    ):
        """Test checkout fails when inventory reservation fails"""
        mock_get_cart.return_value = {
            'success': True,
            'items': [
                {
                    'itemId': 1, 
                    'quantity': 2, 
                    'unitPrice': 10.0,
                    'lineTotal': 20.0
                }
            ],
            'totalAmount': 20.0
        }
        mock_clear.return_value = {'success': True}
        mock_reserve.side_effect = Exception("Insufficient inventory")
        
        response = client.post("/checkout", json={
            "userId": "user123"
        })
        
        assert response.status_code == 500
        data = response.json()
        assert "Checkout failed" in data["detail"]
    
    @patch('src.main.get_cart')
    def test_checkout_empty_cart(self, mock_get_cart, client):
        """Test checkout with empty cart"""
        mock_get_cart.return_value = {
            'success': True,
            'items': [],
            'totalAmount': 0.0
        }
        
        response = client.post("/checkout", json={
            "userId": "user123"
        })
        
        assert response.status_code == 400
        data = response.json()
        assert "empty cart" in data["detail"]
    
    @patch('src.main.release_inventory')
    @patch('src.main.cancel_order')
    @patch('src.main.get_cart')
    @patch('src.main.clear_cart')
    @patch('src.main.reserve_inventory')
    @patch('src.main.create_order')
    @patch('src.main.create_payment')
    def test_checkout_payment_fails_compensation_runs(
        self, mock_create_payment, mock_create_order, 
        mock_reserve, mock_clear, mock_get_cart, mock_cancel_comp, mock_release_comp, client
    ):
        """Test checkout payment failure triggers compensations"""
        mock_get_cart.return_value = {
            'success': True,
            'items': [
                {
                    'itemId': 1, 
                    'quantity': 2, 
                    'unitPrice': 10.0,
                    'lineTotal': 20.0
                }
            ],
            'totalAmount': 20.0
        }
        mock_clear.return_value = {'success': True}
        mock_reserve.return_value = {'success': True}
        mock_create_order.return_value = {
            'success': True,
            'data': {'orderId': 'order123'}
        }
        mock_create_payment.side_effect = Exception("Payment service unavailable")
        mock_release_comp.return_value = {'success': True}
        mock_cancel_comp.return_value = {'success': True}
        
        response = client.post("/checkout", json={
            "userId": "user123"
        })
        
        assert response.status_code == 500
        assert "Checkout failed" in response.json()["detail"]
        mock_release_comp.assert_called_once()
        mock_cancel_comp.assert_called_once()


class TestCancelOrderWorkflow:
    """Tests for cancel order workflow endpoint"""
    
    @patch('src.main.get_order')
    @patch('src.main.refund_payment')
    @patch('src.main.return_committed_inventory')
    @patch('src.main.update_order_status')
    @patch('src.main.publish_rabbitmq_event')
    def test_cancel_confirmed_order_success(
        self, mock_publish, mock_update_status, mock_return, 
        mock_refund, mock_get_order, client
    ):
        """Test successful cancellation of confirmed order"""
        mock_get_order.return_value = {
            'success': True,
            'data': {
                'orderId': 'order123',
                'status': 'confirmed',
                'paymentId': 'payment123',
                'totalAmount': 20.0,
                'items': [{'itemId': 1, 'quantity': 2}]
            }
        }
        mock_refund.return_value = {'success': True}
        mock_return.return_value = {'success': True}
        mock_update_status.return_value = {'success': True}
        
        response = client.post("/cancel/order123")
        
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        assert data["orderId"] == "order123"
        mock_return.assert_called_once()
        mock_publish.assert_called_once()
    
    @patch('src.main.get_order')
    @patch('src.main.refund_payment')
    @patch('src.main.release_inventory')
    @patch('src.main.update_order_status')
    @patch('src.main.publish_rabbitmq_event')
    def test_cancel_pending_order_success(
        self, mock_publish, mock_update_status, mock_release, 
        mock_refund, mock_get_order, client
    ):
        """Test successful cancellation of pending order"""
        mock_get_order.return_value = {
            'success': True,
            'data': {
                'orderId': 'order123',
                'status': 'pending',
                'paymentId': 'payment123',
                'totalAmount': 20.0,
                'items': [{'itemId': 1, 'quantity': 2}]
            }
        }
        mock_refund.return_value = {'success': True}
        mock_release.return_value = {'success': True}
        mock_update_status.return_value = {'success': True}
        
        response = client.post("/cancel/order123")
        
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        mock_release.assert_called_once()
        mock_publish.assert_called_once()
    
    @patch('src.main.get_order')
    def test_cancel_already_cancelled_order(self, mock_get_order, client):
        """Test cancelling already cancelled order is idempotent"""
        mock_get_order.return_value = {
            'success': True,
            'data': {
                'orderId': 'order123',
                'status': 'cancelled',
                'paymentId': 'payment123',
                'totalAmount': 20.0,
                'items': []
            }
        }
        
        response = client.post("/cancel/order123")
        
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "already_cancelled"
        assert data["orderId"] == "order123"
    
    @patch('src.main.get_order')
    def test_cancel_invalid_status_order(self, mock_get_order, client):
        """Test cancelling order with invalid status fails"""
        mock_get_order.return_value = {
            'success': True,
            'data': {
                'orderId': 'order123',
                'status': 'delivered',
                'paymentId': 'payment123',
                'totalAmount': 20.0,
                'items': []
            }
        }
        
        response = client.post("/cancel/order123")
        
        assert response.status_code == 500
        data = response.json()
        assert "Cannot cancel order" in data["detail"]
    
    @patch('src.main.get_order')
    def test_cancel_order_without_payment(self, mock_get_order, client):
        """Test cancelling order without payment fails"""
        mock_get_order.return_value = {
            'success': True,
            'data': {
                'orderId': 'order123',
                'status': 'pending',
                'paymentId': None,
                'totalAmount': 20.0,
                'items': []
            }
        }
        
        response = client.post("/cancel/order123")
        
        assert response.status_code == 500
        data = response.json()
        assert "no payment to refund" in data["detail"]
    
    @patch('src.main.get_order')
    @patch('src.main.refund_payment')
    @patch('src.main.reserve_inventory')
    def test_cancel_order_refund_fails_compensation_runs(
        self, mock_reserve, mock_refund, mock_get_order, client
    ):
        """Test cancel order refund failure triggers compensations"""
        mock_get_order.return_value = {
            'success': True,
            'data': {
                'orderId': 'order123',
                'status': 'confirmed',
                'paymentId': 'payment123',
                'totalAmount': 20.0,
                'items': [{'itemId': 1, 'quantity': 2}]
            }
        }
        mock_refund.side_effect = Exception("Refund failed")
        
        response = client.post("/cancel/order123")
        
        assert response.status_code == 500
        data = response.json()
        assert "Order cancellation failed" in data["detail"]


class TestHelperFunctions:
    """Tests for helper functions in tasks.py"""
    
    @patch('src.tasks.requests')
    def test_get_cart_success(self, mock_requests):
        """Test get_cart helper function"""
        from src.tasks import get_cart
        
        mock_response = Mock()
        mock_response.json.return_value = {
            'success': True,
            'items': [{'itemId': 1, 'quantity': 2}]
        }
        mock_response.raise_for_status.return_value = None
        mock_requests.get.return_value = mock_response
        
        result = get_cart("user123")
        assert result['success'] is True
        assert len(result['items']) == 1
    
    @patch('src.tasks.requests')
    def test_reserve_inventory_success(self, mock_requests):
        """Test reserve_inventory helper function"""
        from src.tasks import reserve_inventory
        
        mock_response = Mock()
        mock_response.json.return_value = {'success': True}
        mock_response.raise_for_status.return_value = None
        mock_requests.post.return_value = mock_response
        
        result = reserve_inventory([{'itemId': 1, 'quantity': 2}], "order123")
        assert result['success'] is True
    
    @patch('src.tasks.requests')
    def test_get_order_success(self, mock_requests):
        """Test get_order helper function"""
        from src.tasks import get_order
        
        mock_response = Mock()
        mock_response.json.return_value = {
            'success': True,
            'data': {'orderId': 'order123', 'status': 'confirmed'}
        }
        mock_response.raise_for_status.return_value = None
        mock_requests.get.return_value = mock_response
        
        result = get_order("order123")
        assert result['success'] is True
        assert result['data']['orderId'] == 'order123'
    
    @patch('src.tasks.requests')
    def test_return_inventory_success(self, mock_requests):
        """Test return_inventory helper function"""
        from src.tasks import return_inventory
        
        mock_response = Mock()
        mock_response.json.return_value = {'success': True}
        mock_response.raise_for_status.return_value = None
        mock_requests.post.return_value = mock_response
        
        result = return_inventory([{'itemId': 1, 'quantity': 2}], "order123")
        assert result['success'] is True


class TestCompensationFunctions:
    """Tests for compensation functions"""
    
    @patch('src.compensations.requests')
    def test_release_inventory_compensation(self, mock_requests):
        """Test release_inventory compensation function"""
        from src.compensations import release_inventory
        
        mock_response = Mock()
        mock_response.json.return_value = {'success': True}
        mock_response.raise_for_status.return_value = None
        mock_requests.post.return_value = mock_response
        
        result = release_inventory([{'itemId': 1, 'quantity': 2}], "order123")
        assert result['success'] is True
    
    @patch('src.compensations.requests')
    def test_refund_payment_compensation(self, mock_requests):
        """Test refund_payment compensation function"""
        from src.compensations import refund_payment
        
        mock_response = Mock()
        mock_response.json.return_value = {'success': True}
        mock_response.raise_for_status.return_value = None
        mock_requests.post.return_value = mock_response
        
        result = refund_payment("payment123", 20.0)
        assert result['success'] is True
    
    @patch('src.compensations.requests')
    def test_cancel_order_compensation(self, mock_requests):
        """Test cancel_order compensation function"""
        from src.compensations import cancel_order
        
        mock_response = Mock()
        mock_response.json.return_value = {'success': True}
        mock_response.raise_for_status.return_value = None
        mock_requests.patch.return_value = mock_response
        
        result = cancel_order("order123")
        assert result['success'] is True


class TestRabbitMQPublisher:
    """Tests for RabbitMQ event publishing"""
    
    @patch('src.main.pika')
    def test_publish_rabbitmq_event_success(self, mock_pika):
        """Test successful RabbitMQ event publishing"""
        from src.main import publish_rabbitmq_event
        
        mock_connection = Mock()
        mock_channel = Mock()
        mock_pika.BlockingConnection.return_value = mock_connection
        mock_connection.channel.return_value = mock_channel
        
        publish_rabbitmq_event('order.confirmed', {
            'orderId': 'order123',
            'totalAmount': 20.0
        })
        
        mock_channel.exchange_declare.assert_called_once()
        mock_channel.basic_publish.assert_called_once()
        mock_connection.close.assert_called_once()
    
    @patch('src.main.pika')
    def test_publish_rabbitmq_event_failure_handled(self, mock_pika):
        """Test RabbitMQ event publishing handles failures gracefully"""
        from src.main import publish_rabbitmq_event
        
        mock_pika.BlockingConnection.side_effect = Exception("Connection failed")
        
        try:
            publish_rabbitmq_event('order.confirmed', {
                'orderId': 'order123',
                'totalAmount': 20.0
            })
        except Exception:
            pytest.fail("publish_rabbitmq_event should not raise exception")


if __name__ == "__main__":
    pytest.main([__file__])