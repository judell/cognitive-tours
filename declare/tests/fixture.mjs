// Every viewer test runs against maps/fixture/ (frozen test data), not the default map. verify opens
// the page with no query string, so each script starts by loading it again with ?map=fixture.
export async function loadFixture({ drive, page }) {
  const url = new URL(page.url());
  url.hash = "";
  url.searchParams.set("map", "fixture");
  await page.goto(url.toString());
  await drive.settleData();
  await drive.settleMotion();
  // the files arrive one request after another; the network can go quiet between two of them
  for (let i = 0; i < 50 && !(await drive.read("app.ready")); i++) { await drive.waitReal(100); await drive.settleData(); }
  await drive.settleMotion();
}
