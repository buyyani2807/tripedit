// Opens a tool in the full-screen photo editor, collage or Instant photos the way a person does: on a phone an open panel is closed
// with its tick first, because the tool buttons are only there while no panel is open.
exports.close = async page => { const t = page.locator('[data-act=phOk]:visible').first(); if (await t.count()) { await t.click(); await page.waitForTimeout(120); } };
exports.open = async (page, t, wait = 200) => { await exports.close(page); await page.click(`.phrail [data-act=tool][data-t=${t}]`); await page.waitForTimeout(wait); };
