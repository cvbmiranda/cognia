def test_healthcheck_retorna_ok(client_sem_auth):
    # Rota de healthcheck deve responder 200 sem exigir autenticação JWT
    response = client_sem_auth.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_cors_preflight_retorna_allow_origin(client_sem_auth):
    # Simula requisição preflight do frontend Next.js rodando em localhost:3000
    response = client_sem_auth.options(
        "/pacientes/",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert (
        response.headers.get("access-control-allow-origin") == "http://localhost:3000"
    )
