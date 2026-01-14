import json
import os
import uuid
from contextlib import asynccontextmanager
from typing import Optional
import time
from datetime import datetime, UTC
import pika
import requests
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, status
from pydantic import BaseModel

from src.tasks import (
    get_cart,
    clear_cart,
    reserve_inventory,
    create_order,
    create_payment,
    commit_inventory,
    update_order_payment,
    update_order_status,
    get_order,
    return_inventory as return_committed_inventory,
)

from src.compensations import (
    restore_cart,
    release_inventory,
    cancel_order,
    refund_payment,
)

load_dotenv()


def publish_rabbitmq_event(routing_key: str, message: dict):
    try:
        RABBITMQ_HOST = os.getenv("RABBITMQ_HOST", "rabbitmq-service")
        RABBITMQ_USER = os.getenv("RABBITMQ_USER", "admin")
        RABBITMQ_PASS = os.getenv("RABBITMQ_PASS", "password")
        EXCHANGE_NAME = os.getenv("EXCHANGE_NAME", "supermarket_exchange")

        credentials = pika.PlainCredentials(RABBITMQ_USER, RABBITMQ_PASS)
        parameters = pika.ConnectionParameters(
            host=RABBITMQ_HOST, credentials=credentials
        )
        connection = pika.BlockingConnection(parameters)
        channel = connection.channel()

        channel.exchange_declare(
            exchange=EXCHANGE_NAME, exchange_type="topic", durable=True
        )
        channel.basic_publish(
            exchange=EXCHANGE_NAME,
            routing_key=routing_key,
            body=json.dumps(message),
            properties=pika.BasicProperties(delivery_mode=2),
        )
        connection.close()
        print(f"Published event to {routing_key}: {message}")
    except Exception as e:
        print(f"Failed to publish event to {routing_key}: {e}")


class CheckoutRequest(BaseModel):
    userId: str
    paymentMethod: str = "card"
    paymentMethodId: Optional[str] = None


class CheckoutResponse(BaseModel):
    status: str
    orderId: str
    stripeCheckoutUrl: Optional[str] = None
    message: str
    workflowId: Optional[str] = None


class CancelOrderResponse(BaseModel):
    status: str
    orderId: str
    message: str


class WebhookPaymentData(BaseModel):
    orderId: str
    paymentId: str
    userId: str
    totalAmount: float
    status: str


class WebhookResponse(BaseModel):
    status: str
    orderId: str
    message: str


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events"""
    print("Starting Orchestrator Service...")
    print("Direct HTTP orchestration mode - no Conductor required")
    print("Orchestrator Service is ready!")
    yield
    print("Shutting down Orchestrator Service...")


app = FastAPI(
    title="Orchestrator Service",
    description="Direct HTTP-based checkout workflow orchestration with Saga pattern",
    version="1.0.0",
    lifespan=lifespan,
)


@app.get("/")
async def root():
    """Root endpoint"""
    return {"service": "orchestrator-service", "status": "running", "version": "1.0.0"}


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "orchestrator-service",
        "timestamp": datetime.now(UTC).isoformat()
    }


@app.post("/checkout", response_model=CheckoutResponse)
async def checkout(request: CheckoutRequest):
    """
    Initiate checkout workflow with Stripe Checkout Session.

    Workflow steps:
    1. Get cart items
    2. Clear cart (optimistic - will restore on failure)
    3. Reserve inventory (2-phase commit - phase 1)
    4. Create order with status 'pending_payment'
    5. Create Stripe Checkout Session

    User completes payment at Stripe, then webhook completes the order.
    """
    workflow_id = str(uuid.uuid4())
    user_id = request.userId

    workflow_state = {
        "workflow_id": workflow_id,
        "user_id": user_id,
        "completed_steps": [],
        "data": {},
    }

    try:
        # Step 1: Get cart
        print(f"[{workflow_id}] Step 1: Getting cart for user {user_id}")
        cart_data = get_cart(user_id)
        cart_items = cart_data.get("items", [])

        if not cart_items:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot checkout with empty cart",
            )

        total_amount = sum(item.get("lineTotal", 0) for item in cart_items)

        workflow_state["completed_steps"].append("get_cart")
        workflow_state["data"]["cart_items"] = cart_items
        workflow_state["data"]["total_amount"] = total_amount

        # Step 2: Clear cart
        print(f"[{workflow_id}] Step 2: Clearing cart")
        cart_snapshot = cart_items.copy()
        clear_cart(user_id)
        workflow_state["completed_steps"].append("clear_cart")
        workflow_state["data"]["cart_snapshot"] = cart_snapshot

        # Step 3: Reserve inventory
        print(f"[{workflow_id}] Step 3: Reserving inventory")
        reserve_items = [
            {
                "itemId": (
                    int(item["itemId"])
                    if "itemId" in item
                    else int(item.get("item_id", 0))
                ),
                "quantity": int(item["quantity"]),
            }
            for item in cart_items
        ]
        reserve_inventory(reserve_items, workflow_id)
        workflow_state["completed_steps"].append("reserve_inventory")
        workflow_state["data"]["reserve_items"] = reserve_items

        # Step 4: Create order with pending_payment status
        print(f"[{workflow_id}] Step 4: Creating order")
        order_items = [
            {
                "itemId": (
                    int(item["itemId"])
                    if "itemId" in item
                    else int(item.get("item_id", 0))
                ),
                "itemName": item.get("itemName", item.get("item_name", "Unknown")),
                "quantity": int(item["quantity"]),
                "price": float(
                    item.get("unitPrice", 0)
                ),  # Use unitPrice from cart service
            }
            for item in cart_items
        ]

        order_response = create_order(user_id, order_items, total_amount)

        order_data = order_response.get("data", {})
        actual_order_id = order_data.get("orderId")
        workflow_state["completed_steps"].append("create_order")
        workflow_state["data"]["order_id"] = actual_order_id

        # Step 5: Create Stripe Checkout Session
        print(f"[{workflow_id}] Step 5: Creating Stripe Checkout Session")

        # Build success and cancel URLs
        # Build success and cancel URLs based on frontend base URL
        FRONTEND_BASE = os.getenv("FRONTEND_BASE_URL", "http://supermarket.local")
        # Redirect to existing orders success page which will call webhook and route to order details
        success_url = f"{FRONTEND_BASE}/order/success?orderId={actual_order_id}&session_id={{CHECKOUT_SESSION_ID}}"
        cancel_url = f"{FRONTEND_BASE}/cart"

        payment_response = create_payment(
            {
                "orderId": actual_order_id,
                "userId": user_id,
                "amount": total_amount,
                "currency": "sgd",
                "paymentMethod": "card",
                "successUrl": success_url,
                "cancelUrl": cancel_url,
                "createCheckoutSession": True,
            }
        )

        payment_data = payment_response.get("data", {})
        stripe_checkout_url = payment_data.get("checkoutUrl")  # Stripe session URL
        payment_id = payment_data.get("paymentId")

        workflow_state["completed_steps"].append("create_payment")
        workflow_state["data"]["payment_id"] = payment_id

        print(f"[{workflow_id}] Checkout initiated! Waiting for payment completion.")

        return CheckoutResponse(
            status="pending_payment",
            orderId=actual_order_id,
            stripeCheckoutUrl=stripe_checkout_url,
            message="Please complete payment at Stripe",
            workflowId=workflow_id,
        )
    except HTTPException:
        # Re-raise HTTPException to preserve status code (e.g., 400 for empty cart)
        raise
    except requests.exceptions.HTTPError as e:
        # Extract detailed error from response body
        error_detail = str(e)
        try:
            if e.response is not None:
                error_body = e.response.json()
                if isinstance(error_body, dict):
                    if "detail" in error_body:
                        detail = error_body["detail"]
                        if isinstance(detail, dict):
                            if "failedItems" in detail:
                                failed = (
                                    detail["failedItems"][0]
                                    if detail["failedItems"]
                                    else {}
                                )
                                msg = detail.get("message", "Operation failed")
                                reason = failed.get("reason", str(failed))
                                error_detail = f"{msg}: {reason}"
                            elif "message" in detail:
                                error_detail = detail["message"]
                            else:
                                error_detail = str(detail)
                        else:
                            error_detail = str(detail)
                    elif "message" in error_body:
                        error_detail = error_body["message"]
        except BaseException:
            pass

        print(f"[{workflow_id}] Workflow failed: {error_detail}")
        print(f"[{workflow_id}] Running compensations...")
        await run_compensations(workflow_state)

        raise HTTPException(
            status_code=500,
            detail=f"Checkout failed: {error_detail}. Compensations executed.",
        )
    except Exception as e:
        # Workflow failed - run compensations
        last_step = (
            workflow_state["completed_steps"][-1]
            if workflow_state["completed_steps"]
            else "start"
        )
        print(f"[{workflow_id}] Workflow failed at step: {last_step}")
        print(f"[{workflow_id}] Error: {str(e)}")
        print(f"[{workflow_id}] Running compensations...")

        await run_compensations(workflow_state)

        raise HTTPException(
            status_code=500,
            detail=f"Checkout failed: {str(e)}. Compensations executed.",
        )


@app.post("/cancel/{orderId}", response_model=CancelOrderResponse)
async def cancel_order_workflow(orderId: str):
    workflow_state = {"orderId": orderId, "completed_steps": [], "data": {}}

    try:
        order_response = get_order(orderId)
        order_data = order_response.get("data", {})
        workflow_state["completed_steps"].append("get_order")
        workflow_state["data"]["order"] = order_data

        current_status = order_data.get("status")

        if current_status == "cancelled":
            return CancelOrderResponse(
                status="already_cancelled",
                orderId=orderId,
                message="Order is already cancelled",
            )

        if current_status not in ["pending", "confirmed"]:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot cancel order with status '{current_status}'",
            )

        payment_id = order_data.get("paymentId")
        total_amount = order_data.get("totalAmount")
        items = order_data.get("items", [])

        workflow_state["data"]["payment_id"] = payment_id
        workflow_state["data"]["total_amount"] = total_amount
        workflow_state["data"]["items"] = items

        if payment_id:
            # Only attempt refund if this looks like a real payment token that we can refund.
            # Skip demo IDs (pm_demo_*) and Stripe checkout session IDs (cs_*),
            # as well as any unknown formats.
            if payment_id.startswith("pm_") and not payment_id.startswith("pm_demo_"):
                print(f"[{orderId}] Step 2: Refunding payment {payment_id}")
                refund_payment(payment_id, total_amount)
                workflow_state["completed_steps"].append("refund_payment")
            else:
                print(f"[{orderId}] Skipping refund for non-refundable paymentId: {payment_id}")
        else:
            print(f"[{orderId}] No paymentId on order; skipping refund and proceeding to cancel")

        print(f"[{orderId}] Step 3: Returning inventory")
        if current_status == "confirmed":
            return_committed_inventory(items, orderId)
        else:
            release_inventory(items, orderId)
        workflow_state["completed_steps"].append("release_inventory")

        print(f"[{orderId}] Step 4: Updating order status to cancelled")
        update_order_status(orderId, "cancelled")
        workflow_state["completed_steps"].append("update_order_status")

        print(f"[{orderId}] Step 5: Publishing refund notification event")
        publish_rabbitmq_event(
            "order.refund",
            {"orderId": orderId, "amount": total_amount, "status": "refunded"},
        )
        workflow_state["completed_steps"].append("send_notification")

        print(f"[{orderId}] Cancel workflow completed successfully")

        return CancelOrderResponse(
            status="success",
            orderId=orderId,
            message="Order cancelled and refunded successfully",
        )

    except requests.exceptions.HTTPError as e:
        error_detail = str(e)
        try:
            if e.response is not None:
                error_body = e.response.json()
                error_detail = error_body.get(
                    "detail", error_body.get("message", str(e))
                )
        except BaseException:
            pass

        print(f"[{orderId}] Cancel workflow failed: {error_detail}")
        print(f"[{orderId}] Running compensations...")
        await run_cancel_compensations(workflow_state)

        raise HTTPException(
            status_code=500,
            detail=f"Order cancellation failed: {error_detail}. Compensations executed.",
        )
    except Exception as e:
        print(f"[{orderId}] Cancel workflow failed: {str(e)}")
        print(f"[{orderId}] Running compensations...")
        await run_cancel_compensations(workflow_state)

        raise HTTPException(
            status_code=500,
            detail=f"Order cancellation failed: {str(e)}. Compensations executed.",
        )


async def run_cancel_compensations(workflow_state: dict):
    completed = workflow_state["completed_steps"]
    data = workflow_state["data"]
    order_id = workflow_state["orderId"]

    print(f"[{order_id}] Compensating cancel workflow...")

    if "update_order_status" in completed:
        try:
            print(f"[{order_id}] Compensation: Reverting order status")
            original_status = data.get("order", {}).get("status", "confirmed")
            update_order_status(order_id, original_status)
        except Exception as e:
            print(f"[{order_id}] Failed to revert order status: {e}")

    if "release_inventory" in completed:
        try:
            print(f"[{order_id}] Compensation: Re-reserving inventory")
            reserve_inventory(data.get("items", []), order_id)
        except Exception as e:
            print(f"[{order_id}] Failed to re-reserve inventory: {e}")

    if "refund_payment" in completed:
        print(f"[{order_id}] Cannot reverse refund - manual intervention required")

    print(f"[{order_id}] Cancel compensations completed")


async def run_compensations(workflow_state: dict):
    """Run compensation actions in reverse order of completed steps"""
    completed = workflow_state["completed_steps"]
    data = workflow_state["data"]
    workflow_id = workflow_state["workflow_id"]

    print(f"[{workflow_id}] Compensating {len(completed)} completed steps...")

    # Reverse order compensations
    if "send_notification" in completed:
        # No compensation needed for notification
        pass

    if "update_order_status" in completed or "create_order" in completed:
        # Cancel order
        try:
            print(f"[{workflow_id}] Compensation: Cancelling order")
            cancel_order(data.get("order_id"))
        except Exception as e:
            print(f"[{workflow_id}] Failed to cancel order: {e}")

    if "commit_inventory" in completed or "reserve_inventory" in completed:
        # Release inventory
        try:
            print(f"[{workflow_id}] Compensation: Releasing inventory")
            release_inventory(data.get("cart_snapshot", []), data.get("order_id"))
        except Exception as e:
            print(f"[{workflow_id}] Failed to release inventory: {e}")

    if "process_payment" in completed:
        # Refund payment
        try:
            print(f"[{workflow_id}] Compensation: Refunding payment")
            refund_payment(data.get("payment_id"), data.get("totalAmount", 0))
        except Exception as e:
            print(f"[{workflow_id}] Failed to refund payment: {e}")

    if "clear_cart" in completed:
        # Restore cart
        try:
            print(f"[{workflow_id}] Compensation: Restoring cart")
            restore_cart(workflow_state["userId"], data.get("cart_snapshot", []))
        except Exception as e:
            print(f"[{workflow_id}] Failed to restore cart: {e}")

    print(f"[{workflow_id}] Compensations completed")


@app.post("/webhook/payment-success", response_model=WebhookResponse)
async def complete_order_after_payment(webhook_data: WebhookPaymentData):
    """
    Complete order after Stripe payment confirmation.
    Called by payment service webhook handler.

    Workflow steps:
    6. Commit inventory (2-phase commit - phase 2)
    7. Update order with payment ID
    8. Update order status to 'confirmed'
    9. Publish order confirmation event
    """
    order_id = webhook_data.orderId
    payment_id = webhook_data.paymentId
    user_id = webhook_data.userId

    print(f"[{order_id}] Webhook: Payment confirmed, completing order")

    try:
        # Get order to verify it exists and get items
        order_response = get_order(order_id)
        order_data = order_response.get("data", {})
        items = order_data.get("items", [])
        # Get totalAmount from ORDER, not from webhook
        total_amount = order_data.get("totalAmount", 0)

        # Step 6: Commit inventory
        print(f"[{order_id}] Step 6: Committing inventory")
        commit_items = [
            {"itemId": int(item["itemId"]), "quantity": int(item["quantity"])}
            for item in items
        ]
        commit_inventory(commit_items, order_id)

        # Step 7: Update order with payment ID
        print(f"[{order_id}] Step 7: Updating order with payment ID")
        update_order_payment(order_id, payment_id)

        # Step 8: Update order status to confirmed
        print(f"[{order_id}] Step 8: Updating order status to confirmed")
        update_order_status(order_id, "confirmed")

        # Step 9: Publish order confirmation event
        print(f"[{order_id}] Step 9: Publishing order confirmation event")
        publish_rabbitmq_event(
            "order.confirmed",
            {
                "orderId": order_id,
                "userId": user_id,
                "totalAmount": total_amount,
                "status": "confirmed",
            },
        )

        print(f"[{order_id}] Order completed successfully!")

        return WebhookResponse(
            status="completed", orderId=order_id, message="Order completed successfully"
        )

    except Exception as e:
        print(f"[{order_id}] Failed to complete order: {str(e)}")

        # Compensation: Refund payment, release inventory, cancel order
        try:
            print(f"[{order_id}] Running webhook failure compensations...")

            # Refund the payment
            refund_payment(payment_id, total_amount)

            # Release inventory
            release_inventory(commit_items, order_id)

            # Cancel order
            update_order_status(order_id, "cancelled")

            print(f"[{order_id}] Compensations completed")
        except Exception as comp_error:
            print(f"[{order_id}] Compensation failed: {comp_error}")

        raise HTTPException(
            status_code=500, detail=f"Failed to complete order: {str(e)}"
        )


@app.post("/webhook/payment-failed", response_model=WebhookResponse)
async def handle_payment_failure(webhook_data: WebhookPaymentData):
    """
    Handle failed or cancelled Stripe payments.
    Called by payment service webhook handler.

    Compensation steps:
    - Release reserved inventory
    - Cancel order
    - Restore cart (optional)
    """
    order_id = webhook_data.orderId
    user_id = webhook_data.userId

    print(f"[{order_id}] Webhook: Payment failed/cancelled, cleaning up")

    try:
        # Get order to get items
        order_response = get_order(order_id)
        order_data = order_response.get("data", {})
        items = order_data.get("items", [])

        # Release reserved inventory
        print(f"[{order_id}] Releasing reserved inventory")
        release_items = [
            {"itemId": int(item["itemId"]), "quantity": int(item["quantity"])}
            for item in items
        ]
        release_inventory(release_items, order_id)

        # Cancel order
        print(f"[{order_id}] Cancelling order")
        update_order_status(order_id, "cancelled")

        # Optionally restore cart
        print(f"[{order_id}] Restoring cart for user {user_id}")
        restore_cart(user_id, items)

        print(f"[{order_id}] Payment failure handled successfully")

        return WebhookResponse(
            status="payment_failed_handled",
            orderId=order_id,
            message="Payment failure handled, order cancelled",
        )

    except Exception as e:
        print(f"[{order_id}] Failed to handle payment failure: {str(e)}")
        raise HTTPException(
            status_code=500, detail=f"Failed to handle payment failure: {str(e)}"
        )


# --- Demo Helper Endpoints ---
@app.post("/demo/complete-order")
async def complete_order_manually(request: dict):
    """
    Demo helper: Manually complete a pending order
    Use this when Stripe webhook fails
    """
    try:
        order_id = request.get("orderId")
        if not order_id:
            raise HTTPException(status_code=400, detail="orderId is required")

        # Get order details
        order_response = get_order(order_id)
        order_data = order_response.get("data", {})

        if order_data.get("status") != "pending_payment":
            return {
                "status": "skipped",
                "message": f"Order {order_id} is not in pending_payment status",
                "current_status": order_data.get("status"),
            }

        # Generate mock payment ID
        payment_id = f"pm_demo_{int(time.time())}"

        # Trigger completion
        webhook_data = {
            "orderId": order_id,
            "paymentId": payment_id,
            "userId": order_data.get("userId"),
            "totalAmount": order_data.get("totalAmount"),
            "status": "succeeded",
        }

        # Call the webhook handler directly
        result = await complete_order_after_payment(webhook_data)
        print(result)

        return {
            "status": "completed",
            "message": f"Order {order_id} completed successfully",
            "paymentId": payment_id,
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
