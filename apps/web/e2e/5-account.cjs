const { state, sql, person, code, check, done, eq, BASE, D } = require('./lib.cjs'); const fs = require('fs');
const { KEY, PASS } = state;
(async () => {
  const o = await person('owner'), r = await person('researcher');
  const accept = async (p) => { await p.see('We have updated our terms.'); await p.page.getByRole('checkbox', { name: /I have read and accept/ }).check(); await p.click('Accept and continue'); await p.page.getByText('We have updated our terms.').waitFor({ state: 'detached' }); };
  await check('new terms', 'a researcher is asked on their own pages, once, and can still reach their account', async () => {
    fs.writeFileSync(D + '/legal/terms.md', 'version: test-2\n# Test terms\n\nChanged text used only by the automated check.\n');
    await r.go('/hunter/reports/' + state.privReport); await r.see('We have updated our terms.'); await r.shot('terms-researcher'); await r.link('Export or delete my account'); await r.page.getByRole('heading', { name: 'Export your account data' }).waitFor();
    await r.go('/hunter/reports'); await accept(r); await r.page.getByTestId('hunter-report-' + state.privReport).waitFor();
    await r.page.reload(); await r.page.getByTestId('hunter-report-' + state.privReport).waitFor(); eq(await r.page.getByText('We have updated our terms.').count(), 0);
  });
  await check('export', 'the file holds the researcher\'s report and conversation, sealed or opened with their key', async () => {
    const get = async () => { const dl = r.page.waitForEvent('download', { timeout: 30000 }); await r.click('Download JSON export'); const f = D + '/dl/export.json'; await (await dl).saveAs(f); return fs.readFileSync(f, 'utf8'); };
    await r.go('/settings#account'); const sealed = await get(); eq(sealed.includes('BEGIN PGP MESSAGE'), true); eq(sealed.includes('SSRF in importer'), false);
    await r.page.getByRole('checkbox', { name: /Make my reports and messages readable/ }).check(); await r.fill('Key passphrase', KEY); await r.page.getByRole('button', { name: 'Unlock', exact: true }).click(); await r.page.getByLabel('Key passphrase').waitFor({ state: 'detached', timeout: 20000 });
    const open = JSON.parse(await get()); await r.see('Export downloaded'); await r.shot('export'); const report = open.reports.find((x) => x.id === state.privReport);
    eq([report.titleCiphertext, JSON.stringify(report.messages).includes('Reading it now.'), JSON.stringify(report.files).includes('poc.txt'), JSON.stringify(open).includes('Looks real to me.')], ['SSRF in importer', true, true, false]);
  });
  await check('hand over', 'an owner with a team is told to hand over first, and does it on the Team page', async () => {
    sql("update program_defenders set is_active=true where user_id=(select id from users where full_name='Dana Defender')"); sql("update users set mfa_enabled=true where full_name='Dana Defender'");
    await o.go('/workspace'); await accept(o);
    await o.go('/settings#account'); await o.click('Delete my account'); await o.see(/^Hand over Northstar first/); await o.shot('hand-over-first'); await o.link('Open the team');
    await o.page.getByRole('button', { name: /Change the role of Dana/ }).first().click(); const box = o.page.getByRole('dialog'); await box.getByRole('button', { name: /Make Dana Defender the owner instead/ }).click(); await box.getByLabel('Authenticator code').fill(code('owner')); await o.shot('hand-over'); await box.getByRole('button', { name: 'Make them the owner' }).click(); await box.waitFor({ state: 'detached', timeout: 15000 });
    eq(sql("select string_agg(u.full_name||':'||m.role::text, ',' order by u.full_name) from user_memberships m join users u on u.id=m.user_id join organizations g on g.id=m.organization_id where g.slug='northstar' and u.full_name in ('Dana Defender','Olive Owner')"), 'Dana Defender:ORG_OWNER,Olive Owner:ORG_ADMIN');
  });
  await check('close', 'the last person closes the workspace with their account', async () => {
    // Back to a workspace with Olive alone and nothing open.
    sql("update user_memberships set role='ORG_DEFENDER' where role='ORG_OWNER' and user_id=(select id from users where full_name='Dana Defender')"); sql("update program_defenders set is_active=false where user_id=(select id from users where full_name='Dana Defender')");
    sql("update user_memberships set role='ORG_OWNER' where user_id=(select id from users where full_name='Olive Owner')"); sql("update reports set state='REJECTED_INVALID'");
    await o.go('/settings#account'); await o.click('Delete my account'); await o.see(/will close\.$/); await o.fill('Current password', PASS); await o.fill('6-digit authenticator code', code('owner')); await o.fill('Type DELETE to confirm', 'DELETE');
    const confirm = o.page.getByRole('button', { name: 'Confirm account deletion' }); eq(await confirm.isDisabled(), true); await o.page.getByRole('checkbox', { name: /for good/ }).check(); await o.shot('close-workspace'); await confirm.click(); await o.page.waitForURL(/auth\/login/, { timeout: 15000 });
    eq(sql("select count(*) from user_memberships m join organizations g on g.id=m.organization_id where g.slug='northstar' and m.status='ACTIVE'"), '0');
    await r.go('/programs'); eq(await r.page.getByText('Northstar Disclosure').count(), 0); eq((await r.page.request.get(BASE + '/api/v1/hunter/reports/' + state.privReport)).status(), 200);
  });
  await done();
})();
