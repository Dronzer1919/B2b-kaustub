# 0003: Choices made while building

- Product: the six screens of the specification, filled with the marketplace from the BRD.
- `name`, app ID `com.example.app` and the brand colour are placeholders.
- `@angular/localize` added so text can be translated.
- The session token is kept in `sessionStorage`, not Preferences, so it is not long-lived.
- Unit tests use the same mock as the local server.
- The mock rejects duplicate product names, to exercise server field errors.
- The API contract has not been reviewed by the owner.
- One author wrote both tests and code, not separate roles as in section 8 of the specification.
