# API CA certificate

Place the WeatherlyX API CA certificate here as **`api_ca.pem`** before building a
production release. This file is intentionally absent from the repository — it must
be injected by the CI/CD pipeline from a secrets store (e.g. GitHub Actions Secrets,
Vault) during the release build step.

## Generating / obtaining the cert

```sh
# Extract the CA cert from the live server (replace <host> with api.weatherlyx.app)
openssl s_client -connect <host>:443 -showcerts </dev/null 2>/dev/null \
  | openssl x509 -outform PEM > api_ca.pem
```

Or use the cert exported directly from your CA (preferred if self-issuing).

## Verifying the fingerprint

```sh
openssl x509 -in api_ca.pem -pubkey -noout \
  | openssl pkey -pubin -outform DER \
  | openssl dgst -sha256 -binary \
  | base64
```

This is the SPKI SHA-256 fingerprint that goes in
`android/app/src/main/res/xml/network_security_config.xml`.

## Rotation

See the rotation procedure in `lib/core/security/cert_pinning.dart`.
