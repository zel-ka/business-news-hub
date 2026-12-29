import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env["VITE_SUPABASE_URL"];
const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
const skip = !(url && key);

test("restored business records are not readable without signing in", { skip }, async () => {
  assert.ok(url && key);
  for (const table of ["profiles", "products", "business_settings", "user_roles", "deactivated_accounts"]) {
    const response: Response = await fetch(`${url}/rest/v1/${table}?select=*`, { headers: { apikey: key } });
    if (response.ok) {
      assert.deepEqual(await response.json(), [], `${table} exposed restored data`);
    } else {
      assert.ok([401, 403].includes(response.status), `${table}: unexpected status ${response.status}`);
    }
  }
});

test("anonymous callers cannot execute restored destructive account operations", { skip }, async () => {
  assert.ok(url && key);
  for (const name of ["reset_account_transactions", "deactivate_own_account"]) {
    const response: Response = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ _user_id: "00000000-0000-0000-0000-000000000000" }),
    });
    assert.ok([401, 403, 404].includes(response.status), `${name} was unexpectedly callable: ${response.status}`);
  }
});
