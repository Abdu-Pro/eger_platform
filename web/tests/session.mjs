import assert from "node:assert/strict";
import { test } from "node:test";
const url = "http://127.0.0.1:3314/api/session";
for (const method of ["GET", "POST", "DELETE"]) {
  for (const fake of [false, true]) {
    test(
      method + (fake ? " ignores preview credentials" : " without a session"),
      async () => {
        const headers = fake
          ? {
              cookie: "preview=staff",
              authorization: "Bearer sample",
              "x-role": "publisher",
            }
          : {};
        const response = await fetch(url, {
          method,
          headers,
          redirect: "error",
        });
        assert.equal(response.status, 503);
        assert.match(response.headers.get("cache-control"), /no-store/);
        assert.equal(response.headers.has("set-cookie"), false);
        assert.deepEqual(await response.json(), {
          authenticated: false,
          error: "auth_unavailable",
        });
      },
    );
  }
}
