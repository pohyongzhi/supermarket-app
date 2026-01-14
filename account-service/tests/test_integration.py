"""Integration tests for account service."""
import json
import pytest


def call(client, path, method='GET', body=None):
    """
    Helper function to send HTTP requests to the test client.
    
    Args:
        client: The Flask test client.
        path (str): The endpoint path (e.g., 'user/123').
        method (str): HTTP method (GET, POST, PUT, PATCH, DELETE).
        body (dict, optional): JSON body for POST/PUT/PATCH requests.
    
    Returns:
        dict: Contains 'json' (parsed response) and 'code' (status code).
    """
    mimetype = 'application/json'
    headers = {
        'Content-Type': mimetype,
        'Accept': mimetype
    }

    if method == 'POST':
        response = client.post(path, data=json.dumps(body), headers=headers)
    elif method == 'PUT':
        response = client.put(path, data=json.dumps(body), headers=headers)
    elif method == 'PATCH':
        response = client.patch(path, data=json.dumps(body), headers=headers)
    elif method == 'DELETE':
        response = client.delete(path)
    else:
        response = client.get(path)

    return {
        "json": response.json if response.data else {},
        "code": response.status_code
    }


# --- HEALTH CHECK ---
@pytest.mark.dependency()
def test_health(client):
    """Test that the health check endpoint returns status 200."""
    response = call(client, '/healthz')
    assert response['code'] == 200
    assert response['json']['status'] == 'ok'


# --- GET USER ---
@pytest.mark.dependency(depends=['test_health'])
def test_get_existing_user(client):
    """Test retrieving an existing user returns correct data."""
    # Using the demo user from seeds
    user_id = '11111111-1111-1111-1111-111111111111'
    response = call(client, f'/user/{user_id}')
    
    assert response['code'] == 200
    assert response['json']['userId'] == user_id
    assert response['json']['username'] == 'demo-user'
    assert response['json']['address'] == '123 Demo Street'


@pytest.mark.dependency(depends=['test_health'])
def test_get_nonexistent_user(client):
    """Test retrieving a non-existent user returns 404."""
    user_id = '99999999-9999-9999-9999-999999999999'
    response = call(client, f'/user/{user_id}')
    
    assert response['code'] == 404
    assert 'error' in response['json']
    assert response['json']['error'] == 'User not found'


@pytest.mark.dependency(depends=['test_health'])
def test_get_user_invalid_format(client):
    """Test retrieving a user with invalid ID format."""
    # Flask will still process this, but it won't be found in DB
    user_id = 'invalid-id'
    response = call(client, f'/user/{user_id}')
    
    assert response['code'] == 404
    assert 'error' in response['json']