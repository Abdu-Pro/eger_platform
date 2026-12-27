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

test("disabled account cannot register or send recovery mail", async () => {
  const r = await fetch("http://127.0.0.1:3314/api/account", {
    method: "POST",
    body: new URLSearchParams({ action: "request" }),
  });
  assert.equal(r.status, 503);
  assert.match(r.headers.get("cache-control"), /no-store/);
  assert.equal(r.headers.has("set-cookie"), false);
});

test("default preview cannot export, remove or delete private records", async () => {
  for (const action of ["export","remove","delete"]) {
    const r = await fetch("http://127.0.0.1:3314/api/privacy", { method:"POST", body:new URLSearchParams({action}) });
    assert.equal(r.status,503);
    assert.match(r.headers.get("cache-control"),/no-store/);
    assert.equal(r.headers.has("set-cookie"),false);
  }
});

test("default preview cannot create a staff session", async () => {
  const r = await fetch("http://127.0.0.1:3314/api/staff", {
    method: "POST",
    body: new URLSearchParams({ action: "login", fixture: "publisher" }),
  });
  assert.equal(r.status, 503);
  assert.match(r.headers.get("cache-control"), /no-store/);
  assert.equal(r.headers.has("set-cookie"), false);
});

test("exam writes unavailable in default preview",async()=>{
 const res=await fetch("http://127.0.0.1:3314/api/exams",{method:"POST",body:new URLSearchParams({exam:"sat"})});
 assert.equal(res.status,503);
 assert.match(res.headers.get("cache-control"),/no-store/);
});
