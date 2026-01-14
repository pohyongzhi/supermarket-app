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


def restore_cart(user_id: str, cart_snapshot: List[Dict]) -> Dict[str, Any]:
    """Restore cart items after failure"""
    try:
        # Restore each item to the cart
        for item in cart_snapshot:
            try:
                requests.post(
                    f"{CART_SERVICE_URL}/cart/{user_id}/items",
                    json={"itemId": item["itemId"], "quantity": item["quantity"]},
                    timeout=10,
                )
            except Exception as e:
                print(f"Failed to restore item {item['itemId']}: {e}")

        return {"success": True, "restoredItems": len(cart_snapshot)}
    except Exception as e:
        # Non-critical, don't raise
        print(f"Failed to restore cart: {e}")
        return {"success": False, "error": str(e)}


def release_inventory(items: List[Dict], order_id: str) -> Dict[str, Any]:
    """Release reserved inventory"""
    # Transform to inventory release format
    release_items = [
        {
            "itemId": (
                int(item["itemId"]) if "itemId" in item else int(item.get("item_id", 0))
            ),
            "quantity": int(item["quantity"]),
        }
        for item in items
    ]

    response = requests.post(
        f"{INVENTORY_SERVICE_URL}/inventory/release",
        json={"items": release_items, "orderId": order_id},
        timeout=10,
    )
    response.raise_for_status()
    return response.json()


def cancel_order(order_id: str) -> Dict[str, Any]:
    """Cancel order"""
    try:
        response = requests.patch(
            f"{ORDER_SERVICE_URL}/orders/{order_id}/status",
            json={"status": "cancelled"},
            timeout=10,
        )
        response.raise_for_status()
        return response.json()
    except Exception as e:
        # Non-critical, don't raise
        print(f"Failed to cancel order: {e}")
        return {"success": False, "error": str(e)}


def refund_payment(payment_id: str, amount: float) -> Dict[str, Any]:
    """Refund payment"""
    response = requests.post(
        f"{PAYMENT_SERVICE_URL}/api/payments/refund",
        json={
            "paymentId": payment_id,
            "amount": amount,
            "reason": "requested_by_customer",
        },
        timeout=10,
    )
    response.raise_for_status()
    return response.json()
