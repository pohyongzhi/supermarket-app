import json
import pytest
import io

def call(client, path, method='GET', body=None, file=None, content_type='json'):
    """Helper function to send HTTP requests to the test client."""

    # Handle file uploads (multipart/form-data)
    if file:
        files = [file]
        response = client.request(
            method,
            path,
            data=body or {},
            files=files,
        )

    # Handle JSON requests (Pydantic models)
    elif content_type == 'json' and method in ['POST', 'PUT', 'PATCH'] and body:
        response = client.request(
            method,
            path,
            json=body,
        )
    # Handle form data requests (Form(...))
    elif content_type == 'form' and method in ['POST', 'PUT', 'PATCH'] and body:
        response = client.request(
            method,
            path,
            data=body,
        )

    # Handle GET and other methods
    else:
        response = client.request(method, path)

    return {
        "json": response.json(),
        "code": response.status_code
    }


# doesn't depend on other tests success (always run)
@pytest.mark.dependency()
def test_health(client):
    """Test that the health check endpoint returns status 200."""
    response = call(client, 'health')
    assert response['code'] == 200

##############
# --- READ ---
##############
@pytest.mark.dependency()
def test_get_all_items(client):
    """Test retrieving all items returns the expected default list."""
    response = call(client, 'items')
    assert response['code'] == 200
    items = response["json"]["items"]
    assert len(items) == 3
    assert items[0]["itemId"] == 1
    assert items[0]["itemName"] == "Coke"
    assert items[0]["quantity"] == 10
    assert items[0]["reserve"] == 0
    assert items[0]["price"] == 2.2
    assert items[0]["imageUrl"] == "http://imageurl1"

    assert items[1]["itemId"] == 2
    assert items[1]["itemName"] == "Sprite"
    assert items[1]["quantity"] == 11
    assert items[1]["reserve"] == 0
    assert items[1]["price"] == 4.4
    assert items[1]["imageUrl"] == "http://imageurl2"

    assert items[2]["itemId"] == 3
    assert items[2]["itemName"] == "Pepsi"
    assert items[2]["quantity"] == 5
    assert items[2]["reserve"] == 0
    assert items[2]["price"] == 6.6
    assert items[2]["imageUrl"] == "http://imageurl3"


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_get_one_item(client):
    """Test retrieving one specific item by ID returns correct data."""
    response = call(client, 'items/1')
    assert response['code'] == 200
    assert response["json"]["itemId"] == 1
    assert response["json"]["itemName"] == "Coke"
    assert response["json"]["quantity"] == 10
    assert response["json"]["reserve"] == 0
    assert response["json"]["price"] == 2.2
    assert response["json"]["imageUrl"] == "http://imageurl1"


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_get_one_invalid_item(client):
    """Test retrieving a non-existent item ID returns a 404 error."""
    response = call(client, 'items/55')
    assert response['code'] == 404
    assert response["json"]["detail"] == "Item 55 not found"

################
# --- CREATE ---
################
@pytest.mark.dependency(depends=['test_get_all_items'])
def test_create_one_item(client):
    """Test creating a new item successfully."""

    response = call(client, "/items", 'POST',
        body={"item_name": "Chips", "quantity": 5, "price": 1.23},
        content_type='form'
    )

    assert response['code'] == 201
    assert response["json"]["itemId"] == 4
    assert response["json"]["itemName"] == "Chips"
    assert response["json"]["quantity"] == 5
    assert response["json"]["reserve"] == 0
    assert response["json"]["price"] == 1.23


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_create_item_with_image(client):
    """Test creating a new item with image successfully."""

    test_image = io.BytesIO(b"fake image bytes")
    test_image.name = "test.png"

    response = call(client, "/items", "POST",
        body={"item_name": "Fanta", "quantity": 50, "reserve": 5, "price": 3.3},
        file=("image", ("test.png", test_image, "image/png")),
        content_type='form'
    )

    assert response['code'] == 201
    assert response["json"]["itemId"] == 4
    assert response["json"]["itemName"] == "Fanta"
    assert response["json"]["quantity"] == 50
    assert response["json"]["reserve"] == 5
    assert response["json"]["price"] == 3.3
    assert response["json"]["imageUrl"] == "http://mock-minio/4_test.png"


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_create_no_body(client):
    """Test creating an item with an empty body returns validation error."""
    response = call(client, 'items', 'POST', body={}, content_type="form")

    assert response['code'] == 422
    assert "detail" in response["json"]


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_create_no_quantity(client):
    """Test creating an item without 'quantity' field returns validation error."""
    response = call(client, 'items', 'POST', body={"item_name": "Coke"}, 
                    content_type="form")

    assert response['code'] == 422
    assert "detail" in response["json"]

################
# --- UPDATE ---
################
@pytest.mark.dependency(depends=['test_get_all_items'])
def test_update_item(client):
    """Test updating an item’s name and quantity."""
    response = call(client, '/items/1', 'PATCH',
        body={"item_name": "Chips", "quantity": 5, "price": 4.4},
        content_type='form'
    )

    assert response['code'] == 200
    assert response["json"]["itemId"] == 1
    assert response["json"]["itemName"] == "Chips"
    assert response["json"]["quantity"] == 5
    assert response["json"]["reserve"] == 0
    assert response["json"]["price"] == 4.4


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_update_qty_item(client):
    """Test updating only the quantity of an existing item."""
    response = call(client, '/items/1', 'PATCH', body={"quantity": 5},
        content_type='form')

    assert response['code'] == 200
    assert response["json"]["itemId"] == 1
    assert response["json"]["itemName"] == "Coke"
    assert response["json"]["quantity"] == 5
    assert response["json"]["reserve"] == 0

@pytest.mark.dependency(depends=['test_get_all_items'])
def test_update_image(client):
    """Test updating only the image of an item."""

    test_image = io.BytesIO(b"fake image bytes")
    test_image.name = "test.png"

    response = call(client, '/items/1', 'PATCH',
        body={},
        file=("image", ("test.png", test_image, "image/png")),
        content_type='form'
    )

    assert response['code'] == 200
    assert response["json"]["itemId"] == 1
    assert response["json"]["itemName"] == "Coke"
    assert response["json"]["quantity"] == 10
    assert response["json"]["reserve"] == 0
    assert response["json"]["imageUrl"] == "http://mock-minio/1_test.png"


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_update_invalid_item(client):
    """Test updating a non-existent item returns 404 error."""
    response = call(client, '/items/55', 'PATCH',
                    body={"item_name": "Chips","quantity": 5}, 
                    content_type='form')

    assert response['code'] == 404
    assert response["json"]["detail"] == "Item 55 not found"


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_update_invalid_body_item(client):
    """Test updating an item with invalid fields ignores them and returns item unchanged."""
    response = call(client, '/items/1', 'PATCH', body={"invalid key": "Chips"},
        content_type='form')

    # Invalid fields, error 400
    assert response['code'] == 400
    assert response["json"]["detail"] == "No fields provided for update."


################
# --- DELETE ---
################
@pytest.mark.dependency(depends=['test_get_all_items'])
def test_delete_item(client):
    """Test deleting an existing item returns success."""
    # Create a temp item to delete
    create_response = call(client, '/items', 'POST', 
        body={"item_name": "ToDelete", "quantity": 10, "quantity": 5, "price": 1.23},
        content_type="form"
    )

    item_id = create_response["json"]["itemId"]

    # Now delete it
    response = call(client, f"/items/{item_id}", 'DELETE')
    assert response['code'] == 200


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_delete_invalid_item(client):
    """Test deleting a non-existent item returns 404 error."""
    response = call(client, '/items/999', 'DELETE')

    assert response['code'] == 404
    assert response["json"]["detail"] == "Item 999 not found"

###########################
# --- RESERVE INVENTORY ---
###########################
@pytest.mark.dependency(depends=['test_get_all_items'])
def test_reserve_single_item_success(client):
    """Test successfully reserving a single item."""
    response = call(client, '/inventory/reserve', 'POST', {
        "items": [
            {"itemId": 1, "quantity": 5}
        ],
        "orderId": "ORDER-001"
    })
    
    assert response['code'] == 200
    assert response["json"]["success"] == True
    assert response["json"]["orderId"] == "ORDER-001"
    assert len(response["json"]["reservedItems"]) == 1
    assert response["json"]["reservedItems"][0]["itemId"] == 1
    assert response["json"]["reservedItems"][0]["reservedQuantity"] == 5
    assert response["json"]["reservedItems"][0]["totalReserve"] == 5
    
    # Verify item was updated
    item_response = call(client, 'items/1')
    assert item_response["json"]["reserve"] == 5


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_reserve_multiple_items_success(client):
    """Test successfully reserving multiple items at once."""
    response = call(client, 'inventory/reserve', 'POST', {
        "items": [
            {"itemId": 1, "quantity": 3},
            {"itemId": 2, "quantity": 5}
        ],
        "orderId": "ORDER-002"
    })
    
    assert response['code'] == 200
    assert response["json"]["success"] == True
    assert len(response["json"]["reservedItems"]) == 2


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_reserve_insufficient_stock(client):
    """Test reserving more than available stock returns error."""
    response = call(client, 'inventory/reserve', 'POST', body={
        "items": [
            {"itemId": 1, "quantity": 100}  # More than available
        ]
    })
    
    assert response['code'] == 400
    assert response["json"]["detail"]["success"] == False
    assert "failedItems" in response["json"]["detail"]
    assert "Insufficient stock" in response["json"]["detail"]["failedItems"][0]["reason"]


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_reserve_nonexistent_item(client):
    """Test reserving a non-existent item returns error."""
    response = call(client, 'inventory/reserve', 'POST', {
        "items": [
            {"itemId": 999, "quantity": 5}
        ]
    })
    
    assert response['code'] == 400
    assert response["json"]["detail"]["success"] == False
    assert "not found" in response["json"]["detail"]["failedItems"][0]["reason"]


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_reserve_partial_failure(client):
    """Test reserving mix of valid and invalid items fails for all."""
    response = call(client, 'inventory/reserve', 'POST', {
        "items": [
            {"itemId": 1, "quantity": 2},
            {"itemId": 999, "quantity": 5}  # Invalid item
        ]
    })
    
    assert response['code'] == 400
    assert response["json"]["detail"]["success"] == False
    
    # Verify the valid item was NOT reserved (atomic operation)
    item_response = call(client, 'items/1')
    assert item_response["json"]["reserve"] == 0


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_reserve_zero_quantity(client):
    """Test reserving with zero or negative quantity returns validation error."""
    response = call(client, 'inventory/reserve', 'POST', {
        "items": [
            {"itemId": 1, "quantity": 0}
        ]
    })
    
    assert response['code'] == 422  # Pydantic validation error


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_reserve_empty_items_list(client):
    """Test reserving with empty items list returns success with empty results."""
    response = call(client, 'inventory/reserve', 'POST', {
        "items": []
    })
    
    # Empty list is technically valid, returns success with no items reserved
    assert response['code'] == 200
    assert response["json"]["success"] == True
    assert len(response["json"]["reservedItems"]) == 0

###########################
# --- RELEASE INVENTORY ---
###########################
@pytest.mark.dependency(depends=['test_get_all_items'])
def test_release_success(client):
    """Test successfully releasing previously reserved items."""
    # First reserve some items
    reserve_response = call(client, 'inventory/reserve', 'POST', {
        "items": [
            {"itemId": 1, "quantity": 5}
        ],
        "orderId": "ORDER-003"
    })
    assert reserve_response['code'] == 200
    
    # Now release them
    release_response = call(client, 'inventory/release', 'POST', {
        "items": [
            {"itemId": 1, "quantity": 5}
        ],
        "orderId": "ORDER-003"
    })
    
    assert release_response['code'] == 200
    assert release_response["json"]["success"] == True
    assert release_response["json"]["releasedItems"][0]["releasedQuantity"] == 5
    
    # Verify reserve was decreased
    item_response = call(client, 'items/1')
    assert item_response["json"]["reserve"] == 0


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_release_more_than_reserved(client):
    """Test releasing more than currently reserved returns error. Cleans up reserved units."""
    # Reserve 3 items
    reserve_resp = call(client, 'inventory/reserve', 'POST', {
        "items": [{"itemId": 1, "quantity": 3}]
    })
    assert reserve_resp['code'] == 200
    
    # Try to release 5
    response = call(client, 'inventory/release', 'POST', {
        "items": [{"itemId": 1, "quantity": 5}]
    })
    
    assert response['code'] == 400
    assert response["json"]["detail"]["success"] == False
    assert "Cannot release more than reserved" in response["json"]["detail"]["failedItems"][0]["reason"]

    # Clean up: release the 3 items that were successfully reserved
    cleanup_resp = call(client, 'inventory/release', 'POST', {
        "items": [{"itemId": 1, "quantity": 3}]
    })
    assert cleanup_resp['code'] == 200


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_release_nonexistent_item(client):
    """Test releasing a non-existent item returns error."""
    response = call(client, 'inventory/release', 'POST', {
        "items": [{"itemId": 999, "quantity": 5}]
    })
    
    assert response['code'] == 400
    assert "not found" in response["json"]["detail"]["failedItems"][0]["reason"]

###########################
# --- COMMIT INVENTORY ---
###########################
@pytest.mark.dependency(depends=['test_get_all_items'])
def test_commit_success(client):
    """Test successfully committing reserved inventory."""
    # First reserve items
    reserve_response = call(client, 'inventory/reserve', 'POST', {
        "items": [{"itemId": 1, "quantity": 3}],
        "orderId": "ORDER-004"
    })
    assert reserve_response['code'] == 200
    
    # Get initial quantity
    item_before = call(client, 'items/1')
    initial_quantity = item_before["json"]["quantity"]
    
    # Commit the reservation
    commit_response = call(client, 'inventory/commit', 'POST', {
        "items": [{"itemId": 1, "quantity": 3}],
        "orderId": "ORDER-004"
    })
    
    assert commit_response['code'] == 200
    assert commit_response["json"]["success"] == True
    assert commit_response["json"]["committedItems"][0]["committedQuantity"] == 3
    
    # Verify both quantity and reserve were decreased
    item_after = call(client, 'items/1')
    assert item_after["json"]["quantity"] == initial_quantity - 3
    assert item_after["json"]["reserve"] == 0


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_commit_without_reserve(client):
    """Test committing items that weren't reserved returns error."""
    response = call(client, 'inventory/commit', 'POST', {
        "items": [{"itemId": 2, "quantity": 5}]
    })
    
    assert response['code'] == 400
    assert response["json"]["detail"]["success"] == False
    assert "Cannot commit more than reserved" in response["json"]["detail"]["failedItems"][0]["reason"]


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_commit_more_than_reserved(client):
    """Test committing more than reserved returns error."""
    # Reserve 2 items
    call(client, 'inventory/reserve', 'POST', {
        "items": [{"itemId": 3, "quantity": 2}]
    })
    
    # Try to commit 5
    response = call(client, 'inventory/commit', 'POST', {
        "items": [{"itemId": 3, "quantity": 5}]
    })
    
    assert response['code'] == 400
    assert "Cannot commit more than reserved" in response["json"]["detail"]["failedItems"][0]["reason"]


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_commit_nonexistent_item(client):
    """Test committing a non-existent item returns error."""
    response = call(client, 'inventory/commit', 'POST', {
        "items": [{"itemId": 999, "quantity": 5}]
    })
    
    assert response['code'] == 400
    assert "not found" in response["json"]["detail"]["failedItems"][0]["reason"]

###########################
# --- COMPLEX SCENARIOS ---
###########################
@pytest.mark.dependency(depends=['test_get_all_items'])
def test_reserve_release_reserve_again(client):
    """Test reserve, release, and reserve again workflow."""
    # Reserve
    response1 = call(client, 'inventory/reserve', 'POST', {
        "items": [{"itemId": 1, "quantity": 4}]
    })
    assert response1['code'] == 200
    
    # Release
    response2 = call(client, 'inventory/release', 'POST', {
        "items": [{"itemId": 1, "quantity": 4}]
    })
    assert response2['code'] == 200
    
    # Reserve again
    response3 = call(client, 'inventory/reserve', 'POST', {
        "items": [{"itemId": 1, "quantity": 4}]
    })
    assert response3['code'] == 200


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_full_order_workflow(client):
    """Test complete order workflow: reserve -> commit."""
    item_id = 2
    reserve_qty = 3
    
    # Get initial state
    initial_item = call(client, f'items/{item_id}')
    initial_quantity = initial_item["json"]["quantity"]
    initial_reserve = initial_item["json"]["reserve"]
    
    # Step 1: Reserve inventory
    reserve_response = call(client, 'inventory/reserve', 'POST', {
        "items": [{"itemId": item_id, "quantity": reserve_qty}],
        "orderId": "ORDER-FULL-001"
    })
    assert reserve_response['code'] == 200
    
    # Verify reserve increased
    after_reserve = call(client, f'items/{item_id}')
    assert after_reserve["json"]["reserve"] == initial_reserve + reserve_qty
    assert after_reserve["json"]["quantity"] == initial_quantity
    
    # Step 2: Commit the order
    commit_response = call(client, 'inventory/commit', 'POST', {
        "items": [{"itemId": item_id, "quantity": reserve_qty}],
        "orderId": "ORDER-FULL-001"
    })
    assert commit_response['code'] == 200
    
    # Verify both quantity and reserve decreased
    after_commit = call(client, f'items/{item_id}')
    assert after_commit["json"]["quantity"] == initial_quantity - reserve_qty
    assert after_commit["json"]["reserve"] == initial_reserve


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_cancelled_order_workflow(client):
    """Test cancelled order workflow: reserve -> release."""
    item_id = 3
    reserve_qty = 2
    
    # Get initial state
    initial_item = call(client, f'items/{item_id}')
    initial_quantity = initial_item["json"]["quantity"]
    initial_reserve = initial_item["json"]["reserve"]
    
    # Reserve inventory
    reserve_response = call(client, 'inventory/reserve', 'POST', {
        "items": [{"itemId": item_id, "quantity": reserve_qty}],
        "orderId": "ORDER-CANCEL-001"
    })
    assert reserve_response['code'] == 200
    
    # Cancel order by releasing
    release_response = call(client, 'inventory/release', 'POST', {
        "items": [{"itemId": item_id, "quantity": reserve_qty}],
        "orderId": "ORDER-CANCEL-001"
    })
    assert release_response['code'] == 200
    
    # Verify we're back to initial state
    final_item = call(client, f'items/{item_id}')
    assert final_item["json"]["quantity"] == initial_quantity
    assert final_item["json"]["reserve"] == initial_reserve


@pytest.mark.dependency(depends=['test_get_all_items'])
def test_multiple_sequential_reservations(client):
    """Test multiple sequential reservations on the same item with state-aware assertion."""
    item_id = 1
    # Get initial state
    initial_item = call(client, f'items/{item_id}')
    initial_reserve = initial_item["json"]["reserve"]

    # Reserve from order 1
    response1 = call(client, 'inventory/reserve', 'POST', {
        "items": [{"itemId": item_id, "quantity": 2}],
        "orderId": "ORDER-A"
    })
    assert response1['code'] == 200
    
    # Reserve from order 2
    response2 = call(client, 'inventory/reserve', 'POST', {
        "items": [{"itemId": item_id, "quantity": 3}],
        "orderId": "ORDER-B"
    })
    assert response2['code'] == 200
    
    # Check total reserve
    item = call(client, f'items/{item_id}')
    assert item["json"]["reserve"] == initial_reserve + 5

    # Cleanup: release added reserve
    cleanup = call(client, 'inventory/release', 'POST', {
        "items": [{"itemId": item_id, "quantity": 5}]
    })
    assert cleanup['code'] == 200

import threading

@pytest.mark.dependency(depends=['test_get_all_items'])
def test_concurrent_reserve_no_overbooking(client):
    """Concurrent reserve attempts should not overbook beyond available; uses a temp item and cleans up."""
    # Create isolated item
    created = call(client, '/items', 'POST', 
                   {"item_name": "ConcurrentItem-R", "quantity": 10, "price": 1},
                    content_type="form"
                )
    item_id = created["json"]["itemId"]

    successes = 0
    lock = threading.Lock()

    def worker():
        nonlocal successes
        resp = call(client, 'inventory/reserve', 'POST', {
            "items": [{"itemId": item_id, "quantity": 1}],
            "orderId": "CONC-R"
        })
        if resp['code'] == 200:
            with lock:
                successes += 1

    threads = [threading.Thread(target=worker) for _ in range(20)]
    for t in threads: t.start()
    for t in threads: t.join()

    # At most 10 can succeed
    assert successes == 10
    final_item = call(client, f'items/{item_id}')
    assert final_item["json"]["reserve"] == 10

    # Cleanup: release and delete
    call(client, 'inventory/release', 'POST', {"items": [{"itemId": item_id, "quantity": 10}]})
    client.delete(f'items/{item_id}')

@pytest.mark.dependency(depends=['test_get_all_items'])
def test_concurrent_commit_no_negative(client):
    """Concurrent commits should not drive quantity/reserve negative; uses a temp item and cleans up."""
    # Create isolated item with qty 10, reserve 10 once, then try 15 concurrent commits of 1
    created = call(client, '/items', 'POST', 
                    {"item_name": "ConcurrentItem-C", "quantity": 10, "price": 1}, 
                    content_type="form"
                )

    item_id = created["json"]["itemId"]
    reserve_resp = call(client, 'inventory/reserve', 'POST', {
        "items": [{"itemId": item_id, "quantity": 10}],
        "orderId": "CONC-C"
    })
    assert reserve_resp['code'] == 200

    successes = 0
    lock = threading.Lock()

    def worker():
        nonlocal successes
        resp = call(client, 'inventory/commit', 'POST',
                body={
                    "items": [{"itemId": item_id, "quantity": 1}],
                    "orderId": "CONC-C"
                }
            )
        if resp['code'] == 200:
            with lock:
                successes += 1

    threads = [threading.Thread(target=worker) for _ in range(15)]
    for t in threads: t.start()
    for t in threads: t.join()

    # Only 10 commits can succeed
    assert successes == 10
    final_item = call(client, f'items/{item_id}')
    assert final_item["json"]["reserve"] == 0
    assert final_item["json"]["quantity"] == 0

    # Cleanup: delete the empty item
    client.delete(f'items/{item_id}')