import pytest
from concurrent.futures import ThreadPoolExecutor
import threading


class TestHealthCheck:
    """Test health check endpoint"""
    
    def test_health_check(self, client):
        """Test that health check returns 200"""
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert data["service"] == "order-service"
        assert "timestamp" in data


class TestCreateOrder:
    """Test order creation"""
    
    def test_create_order_success(self, client, sample_order_data):
        """Test creating a valid order"""
        response = client.post("/orders", json=sample_order_data)
        assert response.status_code == 201
        
        data = response.json()
        assert data["success"] is True
        assert data["message"] == "Order created successfully"
        assert "data" in data
        
        order = data["data"]
        assert "orderId" in order
        assert order["userId"] == sample_order_data["userId"]
        assert order["totalAmount"] == sample_order_data["totalAmount"]
        assert order["status"] == "pending"
        assert len(order["items"]) == 2
        assert "createdAt" in order
        assert "updatedAt" in order
    
    def test_create_order_with_payment_id(self, client, sample_order_data):
        """Test creating an order with payment ID"""
        sample_order_data["paymentId"] = "payment_123"
        response = client.post("/orders", json=sample_order_data)
        assert response.status_code == 201
        
        data = response.json()
        order = data["data"]
        assert order["paymentId"] == "payment_123"
    
    def test_create_order_empty_items(self, client):
        """Test creating an order with empty items list"""
        invalid_data = {
            "userId": "user123",
            "items": [],
            "totalAmount": 10.00
        }
        response = client.post("/orders", json=invalid_data)
        assert response.status_code == 422  # Validation error
    
    def test_create_order_negative_amount(self, client):
        """Test creating an order with negative total amount"""
        invalid_data = {
            "userId": "user123",
            "items": [
                {"itemId": 1, "itemName": "Test", "quantity": 1, "price": 1.00}
            ],
            "totalAmount": -5.00
        }
        response = client.post("/orders", json=invalid_data)
        assert response.status_code == 422  # Validation error
    
    def test_create_order_missing_fields(self, client):
        """Test creating an order with missing required fields"""
        invalid_data = {
            "userId": "user123"
            # Missing items and totalAmount
        }
        response = client.post("/orders", json=invalid_data)
        assert response.status_code == 422  # Validation error
    
    def test_create_order_invalid_item_quantity(self, client):
        """Test creating an order with invalid item quantity"""
        invalid_data = {
            "userId": "user123",
            "items": [
                {"itemId": 1, "itemName": "Test", "quantity": 0, "price": 1.00}
            ],
            "totalAmount": 1.00
        }
        response = client.post("/orders", json=invalid_data)
        assert response.status_code == 422  # Validation error


class TestGetOrder:
    """Test order retrieval"""
    
    def test_get_order_by_id(self, client, sample_order_data):
        """Test retrieving an order by ID"""
        # Create an order first
        create_response = client.post("/orders", json=sample_order_data)
        created_order = create_response.json()["data"]
        order_id = created_order["orderId"]
        
        # Retrieve the order
        response = client.get(f"/orders/{order_id}")
        assert response.status_code == 200
        
        data = response.json()
        assert data["success"] is True
        assert data["data"]["orderId"] == order_id
        assert data["data"]["userId"] == sample_order_data["userId"]
    
    def test_get_nonexistent_order(self, client):
        """Test retrieving a non-existent order returns 404"""
        fake_order_id = "00000000-0000-0000-0000-000000000000"
        response = client.get(f"/orders/{fake_order_id}")
        assert response.status_code == 404
        
        data = response.json()
        assert "not found" in data["detail"].lower()


class TestGetUserOrders:
    """Test user order history"""
    
    def test_get_user_orders(self, client, sample_order_data):
        """Test retrieving all orders for a user"""
        # Create multiple orders for the same user
        client.post("/orders", json=sample_order_data)
        client.post("/orders", json=sample_order_data)
        client.post("/orders", json=sample_order_data)
        
        # Get user orders
        response = client.get(f"/orders/user/{sample_order_data['userId']}")
        assert response.status_code == 200
        
        data = response.json()
        assert data["total"] == 3
        assert len(data["orders"]) == 3
        
        # Verify orders are sorted by createdAt (newest first)
        orders = data["orders"]
        for i in range(len(orders) - 1):
            assert orders[i]["createdAt"] >= orders[i + 1]["createdAt"]
    
    def test_get_user_orders_empty(self, client):
        """Test retrieving orders for a user with no orders"""
        response = client.get("/orders/user/nonexistent_user")
        assert response.status_code == 200
        
        data = response.json()
        assert data["total"] == 0
        assert len(data["orders"]) == 0


class TestUpdateOrderStatus:
    """Test order status updates"""
    
    def test_update_status_to_confirmed(self, client, sample_order_data):
        """Test updating order status from pending to confirmed"""
        # Create an order
        create_response = client.post("/orders", json=sample_order_data)
        order_id = create_response.json()["data"]["orderId"]
        
        # Update status to confirmed
        response = client.patch(
            f"/orders/{order_id}/status",
            json={"status": "confirmed"}
        )
        assert response.status_code == 200
        
        data = response.json()
        assert data["success"] is True
        assert data["message"] == "Order status updated to 'confirmed'"
        assert data["data"]["status"] == "confirmed"
        assert data["data"]["updatedAt"] != data["data"]["createdAt"]
    
    def test_update_status_to_cancelled_from_pending(self, client, sample_order_data):
        """Test updating order status from pending to cancelled"""
        # Create an order
        create_response = client.post("/orders", json=sample_order_data)
        order_id = create_response.json()["data"]["orderId"]
        
        # Update status to cancelled
        response = client.patch(
            f"/orders/{order_id}/status",
            json={"status": "cancelled"}
        )
        assert response.status_code == 200
        
        data = response.json()
        assert data["data"]["status"] == "cancelled"
    
    def test_update_status_to_cancelled_from_confirmed(self, client, sample_order_data):
        """Test updating order status from confirmed to cancelled"""
        # Create and confirm an order
        create_response = client.post("/orders", json=sample_order_data)
        order_id = create_response.json()["data"]["orderId"]
        
        client.patch(f"/orders/{order_id}/status", json={"status": "confirmed"})
        
        # Update status to cancelled
        response = client.patch(
            f"/orders/{order_id}/status",
            json={"status": "cancelled"}
        )
        assert response.status_code == 200
        assert response.json()["data"]["status"] == "cancelled"
    
    def test_invalid_status_transition(self, client, sample_order_data):
        """Test invalid status transition (confirmed to pending)"""
        # Create and confirm an order
        create_response = client.post("/orders", json=sample_order_data)
        order_id = create_response.json()["data"]["orderId"]
        
        client.patch(f"/orders/{order_id}/status", json={"status": "confirmed"})
        
        # Try to update back to pending (invalid)
        response = client.patch(
            f"/orders/{order_id}/status",
            json={"status": "pending"}
        )
        assert response.status_code == 422
        
        data = response.json()
        assert "Invalid status transition" in data["detail"]
    
    def test_invalid_status_transition_from_cancelled(self, client, sample_order_data):
        """Test that cancelled orders cannot be updated (terminal state)"""
        # Create and cancel an order
        create_response = client.post("/orders", json=sample_order_data)
        order_id = create_response.json()["data"]["orderId"]
        
        client.patch(f"/orders/{order_id}/status", json={"status": "cancelled"})
        
        # Try to update to confirmed (invalid)
        response = client.patch(
            f"/orders/{order_id}/status",
            json={"status": "confirmed"}
        )
        assert response.status_code == 422
    
    def test_update_nonexistent_order(self, client):
        """Test updating status of non-existent order"""
        fake_order_id = "00000000-0000-0000-0000-000000000000"
        response = client.patch(
            f"/orders/{fake_order_id}/status",
            json={"status": "confirmed"}
        )
        assert response.status_code == 404
    
    def test_update_with_invalid_status(self, client, sample_order_data):
        """Test updating with an invalid status value"""
        create_response = client.post("/orders", json=sample_order_data)
        order_id = create_response.json()["data"]["orderId"]
        
        response = client.patch(
            f"/orders/{order_id}/status",
            json={"status": "invalid_status"}
        )
        assert response.status_code == 422


class TestDeleteOrders:
    """Test order deletion"""
    
    def test_delete_all_orders(self, client, sample_order_data):
        """Test deleting all orders (development endpoint)"""
        # Create some orders
        client.post("/orders", json=sample_order_data)
        client.post("/orders", json=sample_order_data)
        client.post("/orders", json=sample_order_data)
        
        # Delete all orders
        response = client.delete("/orders")
        assert response.status_code == 200
        
        data = response.json()
        assert data["success"] is True
        assert "Deleted 3 order(s)" in data["message"]
        
        # Verify orders are deleted
        user_response = client.get(f"/orders/user/{sample_order_data['userId']}")
        assert user_response.json()["total"] == 0
    
    def test_delete_empty_collection(self, client):
        """Test deleting when there are no orders"""
        response = client.delete("/orders")
        assert response.status_code == 200
        
        data = response.json()
        assert "Deleted 0 order(s)" in data["message"]


class TestConcurrency:
    """Test concurrent operations"""
    
    def test_concurrent_order_creation(self, client, sample_order_data):
        """Test creating multiple orders concurrently"""
        num_orders = 10
        
        def create_order():
            response = client.post("/orders", json=sample_order_data)
            return response.status_code == 201
        
        # Create orders concurrently
        with ThreadPoolExecutor(max_workers=num_orders) as executor:
            futures = [executor.submit(create_order) for _ in range(num_orders)]
            results = [f.result() for f in futures]
        
        # All should succeed
        assert all(results)
        
        # Verify all orders were created
        user_response = client.get(f"/orders/user/{sample_order_data['userId']}")
        assert user_response.json()["total"] == num_orders
        
        # Verify all orders have unique IDs
        orders = user_response.json()["orders"]
        order_ids = [order["orderId"] for order in orders]
        assert len(order_ids) == len(set(order_ids))  # All unique

