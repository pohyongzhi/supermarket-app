import os
from typing import Dict, Any, List

import requests

# Service URLs from environment
CART_SERVICE_URL = os.getenv("CART_SERVICE_URL", "http://cart-service:8000")
INVENTORY_SERVICE_URL = os.getenv(
    "INVENTORY_SERVICE_URL", "http://inventory-service:8002"
)
ORDER_SERVICE_URL = os.getenv("ORDER_SERVICE_URL", "http://order-service:8001")
PAYMENT_SERVICE_URL = os.getenv("PAYMENT_SERVICE_URL", "http://payment-service:3003")
NOTIFICATION_SERVICE_URL = os.getenv(
    "NOTIFICATION_SERVICE_URL", "http://notification-service:8000"
)


def get_cart(user_id: str) -> Dict[str, Any]:
    """Get cart items for a user"""
    response = requests.get(f"{CART_SERVICE_URL}/cart/{user_id}", timeout=10)
    response.raise_for_status()
    return response.json()


def clear_cart(user_id: str) -> Dict[str, Any]:
    """Clear user's cart"""
    response = requests.delete(f"{CART_SERVICE_URL}/cart/{user_id}", timeout=10)
    response.raise_for_status()
    return {"success": True, "userId": user_id}


def reserve_inventory(items: List[Dict], order_id: str) -> Dict[str, Any]:
    """Reserve inventory for order"""
    # Transform cart items to inventory reserve format
    reserve_items = [
        {"itemId": int(item["itemId"]), "quantity": int(item["quantity"])}
        for item in items
    ]

    response = requests.post(
        f"{INVENTORY_SERVICE_URL}/inventory/reserve",
        json={"items": reserve_items, "orderId": order_id},
        timeout=10,
    )
    response.raise_for_status()
    return response.json()


def create_order(
    user_id: str, items: List[Dict], total_amount: float
) -> Dict[str, Any]:
    """Create order"""
    order_items = []
    for item in items:
        order_items.append(
            {
                "itemId": item.get("itemId"),
                "itemName": item.get("itemName", f"Item {item.get('itemId')}"),
                "quantity": item.get("quantity"),
                "price": item.get("price", 0),
            }
        )

    response = requests.post(
        f"{ORDER_SERVICE_URL}/orders",
        json={"userId": user_id, "items": order_items, "totalAmount": total_amount},
        timeout=10,
    )
    response.raise_for_status()
    return response.json()


def create_payment(payment_data: Dict[str, Any]) -> Dict[str, Any]:
    """Create a payment or Stripe checkout session"""
    if payment_data.get("createCheckoutSession"):
        # Create Stripe Checkout Session
        response = requests.post(
            f"{PAYMENT_SERVICE_URL}/api/payments/checkout-session",
            json=payment_data,
            timeout=10,
        )
    else:
        # Regular payment creation
        response = requests.post(
            f"{PAYMENT_SERVICE_URL}/api/payments", json=payment_data, timeout=10
        )
    response.raise_for_status()
    return response.json()


def process_payment(payment_id: str, payment_method_id: str = None) -> Dict[str, Any]:
    """Process payment"""
    request_body = {}
    if payment_method_id:
        request_body["paymentMethodId"] = payment_method_id

    response = requests.post(
        f"{PAYMENT_SERVICE_URL}/api/payments/{payment_id}/process",
        json=request_body,
        timeout=10,
    )
    response.raise_for_status()
    return response.json()


def commit_inventory(items: List[Dict], order_id: str) -> Dict[str, Any]:
    """Commit reserved inventory"""
    # Transform to inventory commit format
    commit_items = [
        {"itemId": int(item["itemId"]), "quantity": int(item["quantity"])}
        for item in items
    ]

    response = requests.post(
        f"{INVENTORY_SERVICE_URL}/inventory/commit",
        json={"items": commit_items, "orderId": order_id},
        timeout=10,
    )
    response.raise_for_status()
    return response.json()


def update_order_payment(order_id: str, payment_id: str) -> Dict[str, Any]:
    """Update order with payment ID"""
    response = requests.patch(
        f"{ORDER_SERVICE_URL}/orders/{order_id}/payment",
        json={"paymentId": payment_id},
        timeout=10,
    )
    response.raise_for_status()
    return response.json()


def update_order_status(order_id: str, status: str = "confirmed") -> Dict[str, Any]:
    """Update order status"""
    response = requests.patch(
        f"{ORDER_SERVICE_URL}/orders/{order_id}/status",
        json={"status": status},
        timeout=10,
    )
    response.raise_for_status()
    return response.json()


def send_notification(
    order_id: str, message: str = "Your order has been confirmed!"
) -> Dict[str, Any]:
    """Send notification"""
    try:
        response = requests.post(
            f"{NOTIFICATION_SERVICE_URL}/notify/order",
            json={"orderId": order_id, "message": message},
            timeout=10,
        )
        response.raise_for_status()
        return response.json()
    except Exception as e:
        # Notification failure is non-critical
        return {"success": False, "error": str(e)}


def get_order(order_id: str) -> Dict[str, Any]:
    """Get order by ID"""
    response = requests.get(f"{ORDER_SERVICE_URL}/orders/{order_id}", timeout=10)
    response.raise_for_status()
    return response.json()


def return_inventory(items: List[Dict], order_id: str) -> Dict[str, Any]:
    """Return committed inventory back to stock"""
    return_items = [
        {
            "itemId": (
                int(item["itemId"]) if "itemId" in item else int(item.get("item_id", 0))
            ),
            "quantity": int(item["quantity"]),
        }
        for item in items
    ]

    response = requests.post(
        f"{INVENTORY_SERVICE_URL}/inventory/return",
        json={"items": return_items, "orderId": order_id},
        timeout=10,
    )
    response.raise_for_status()
    return response.json()
