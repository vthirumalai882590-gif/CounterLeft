def test_spa_serving_and_api_404(client):
    # Unknown API paths must return JSON 404, never HTML
    missing_api = client.get("/api/v1/does-not-exist")
    assert missing_api.status_code == 404

    # When frontend/dist is built, root and SPA client routes serve HTML
    root = client.get("/")
    assert root.status_code == 200
    assert "text/html" in root.headers["content-type"]
    assert "CounterSlot AI" in root.text

    centres = client.get("/centres")
    assert centres.status_code == 200
    assert "text/html" in centres.headers["content-type"]
