# Operations Runbook

What to do when Wreckwren breaks, and the one-time setup that this depends on. Targets (NFR-09): lose at most 24 hours of data, be back within 4 hours.

## 1. How you find out

| Problem | Who tells you |
|---|---|
| Error in the API, on the website's server or in the hourly job | Email to `OPS_ALERT_EMAIL`, or to `EMAIL_USER` when it is not set. Optional: Slack. |
| Site or database does not answer | The uptime monitor (setup A) |
| Backup or backup trigger failed | GitHub mails the owner of the workflow |

An alert names the problem, the place and the time, never what a person typed. The same problem is reported once in 15 minutes. Errors inside a visitor's browser are not reported.

First steps for an alert: open the project in Vercel, then **Logs**, and look at the time in the message. If it began with a deployment, use **Instant Rollback** on the previous one. A rollback does not undo a database migration.

`PHYSICAL_DB_STORAGE_CRITICAL` means that the database is full: new reports fail until you free space or change the plan.

## 2. One-time setup

**A. Uptime monitor.** At a service outside Vercel, such as UptimeRobot or Better Stack, make two monitors:

- `https://tracewren.vercel.app/` every 5 minutes, status 200.
- `https://tracewren.vercel.app/api/v1/health` every 30 minutes, containing `"status":"ok"`. Each check wakes the database. On the free plan of Neon (100 compute hours a month), a check every 5 minutes would keep it awake all the time and use that up: 0.25 units for 730 hours are about 180. On a paid plan, use 5 minutes (NFR-09).

**B. Alerts.** In Vercel, set `OPS_ALERT_EMAIL`, and `OPS_ALERT_SLACK_WEBHOOK` if you use Slack. Without email settings (`EMAIL_HOST`, `EMAIL_USER`, `EMAIL_PASS`) no alert can be mailed.

**C. Backups.** Needed because the free plan of Neon keeps only 6 hours of history ([Neon](https://neon.com/docs/postgres/backup-restore/history-window)).

1. Make the key pair on your own computer. Keep the private key and its passphrase in two safe places that are not GitHub, Vercel or Cloudflare. **Without it no backup can be opened.**
   ```bash
   gpg --quick-gen-key "Wreckwren backup" ed25519 cert,sign never
   gpg --quick-add-key "$(gpg --list-keys --with-colons 'Wreckwren backup' | awk -F: '/^fpr/{print $10; exit}')" cv25519 encr never
   gpg --armor --export 'Wreckwren backup' > backup-public.asc
   gpg --armor --export-secret-keys 'Wreckwren backup' > backup-private.asc   # move this one to safe places
   ```
2. Make the read-only login: `tools/backup/backup-role.sql` (the command is in the file).
3. Make the bucket. Copies cannot be deleted for 30 days and disappear after 35.
   ```bash
   npx wrangler r2 bucket create wreckwren-backup
   npx wrangler r2 bucket lock add wreckwren-backup keep-30 "" --retention-days 30
   npx wrangler r2 bucket lifecycle add wreckwren-backup expire-35 --expire-days 35
   ```
4. In Cloudflare, make an R2 API token with **Object Read & Write** for the files bucket and the backup bucket only.
5. Fill in GitHub, in `Taha-Asad/Tracewren` only. Each secret is asked for, so it does not end up in the shell history.
   ```bash
   R=Taha-Asad/Tracewren
   gh secret set BACKUP_DATABASE_URL -R $R          # postgresql://bbt_backup:<password>@<direct host>/<database>?sslmode=require
   gh secret set R2_BACKUP_ACCESS_KEY_ID -R $R
   gh secret set R2_BACKUP_SECRET_ACCESS_KEY -R $R
   gh variable set BACKUP_PUBLIC_KEY -R $R < backup-public.asc
   gh variable set R2_ACCOUNT_ID -R $R
   gh variable set R2_FILES_BUCKET -R $R
   gh variable set R2_BACKUP_BUCKET -R $R --body wreckwren-backup   # last: this switches the backup on
   gh workflow run db-backup.yml -R $R
   ```

GitHub switches scheduled workflows off after 60 days without a commit. It sends an email first.

## 3. Recover the database

**Mistake in the last 6 hours:** in Neon, use **Restore** on the branch, to a time before the mistake.

**Everything else:** restore the newest copy into a new database, never over the old one.

1. In Cloudflare, download the newest file in `wreckwren-backup/db/`.
2. In Neon, make a new project with PostgreSQL 16 and copy the owner's **direct** connection.
3. Restore. The script stops if the database is not empty, and checks the rules, the links and the audit log.
   ```bash
   export RESTORE_DATABASE_URL='<owner, direct connection>'
   gpg --decrypt <file>.dump.gpg | tools/backup/restore.sh
   ```
4. Make the login of the API: "Runtime Role Note" in `apps/api/prisma/migrations/README.md`.
5. In Vercel, set `DATABASE_URL` (API login) and `DIRECT_DATABASE_URL` (owner), then redeploy.
6. Open `/api/v1/health`, sign in, open a report, and check the audit log page.
7. Run `backup-role.sql` on the new database and update `BACKUP_DATABASE_URL`.

**Report files lost:** copy `files/` from the backup bucket to the files bucket with `aws s3 sync` and the settings in `.github/workflows/db-backup.yml`.

**What a backup cannot bring back:** the secrets in Vercel. Keep copies of `TOTP_ENCRYPTION_KEY`, `GITHUB_TOKEN_ENCRYPTION_KEY` and `AUDIT_CHECKPOINT_PRIVATE_KEY` with the private backup key. Without them, two-step sign-in and GitHub connections must be set up again and new audit receipts have another key. Reports stay readable only for people who still have their own key or the workspace's recovery file.

## 4. Rehearse

`apps/api/test/live-pg/run-live-pg.sh` rehearses the recovery with test data on every pull request. Do section 3 with a real backup and a new Neon project every three months, and write it down:

| Date | Backup used | Time until the site worked | Done by |
|---|---|---|---|
| | | | |
