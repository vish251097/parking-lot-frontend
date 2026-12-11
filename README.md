# Parking Lot Frontend

Independent browser dashboard for the Parking Lot Spring Boot defect lab. The backend remains in the existing [parking-lot-springboot](https://github.com/vish251097/parking-lot-springboot) repository.

## Run

Requires Node.js 22 or later. No npm dependencies need installing.

Start the backend separately on `http://127.0.0.1:8085`, then run from this repository:

```powershell
npm start
```

Open **http://127.0.0.1:3000/**. This process serves `public/` and forwards `/api/parking` requests to the backend. Browser requests use the frontend origin, so no CORS configuration is needed. Both servers default to loopback access.

Optional settings, set before `npm start`:

```powershell
$env:BACKEND_URL = 'http://127.0.0.1:8086'
$env:PORT = '3001'
npm start
```

`BACKEND_URL` must be an HTTP(S) origin with no path, credentials, query, or fragment. If the backend is unavailable, the dashboard still loads and API calls return a readable HTTP 502 error.

## Test

```powershell
npm test
```

Five server tests verify asset serving, file access boundaries, API method/body/status forwarding, upstream errors, and backend URL validation. They use a stub API; parking business regressions remain in the backend repository. These are server tests, not browser automation.

## Files

- `public/`: existing HTML, CSS and browser JavaScript, extracted unchanged from the backend repository.
- `server.cjs`: local static server and API proxy, using only Node built-in modules.
- `test/`: frontend server tests.

The dashboard and defect guide originate from `vish251097/parking-lot-springboot` at commit `b45d187bb70e2c2d44ac3e4cf5fef750f3675a7a`. The guide and dashboard notice describe the original lab baseline. The backend's current `main` already includes the PL-001 to PL-003 fixes merged through SDLC; actual behavior depends on the backend revision you run.
