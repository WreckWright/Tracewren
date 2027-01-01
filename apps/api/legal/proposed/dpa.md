version: DRAFT-2026-12-30

This agreement is part of the Terms of Use between Tracewren (the **processor**) and the organization that runs a workspace (the **controller**). It applies when Tracewren processes personal data for the controller, and it follows Article 28 of the GDPR and of the UK GDPR. Words that the GDPR defines have the same meaning here. For personal data, this agreement comes before the Terms of Use.

## 1. Subject and duration

The subject, nature and purpose of the processing, the kinds of data and the people concerned are in Annex 1. The agreement lasts as long as the processor holds personal data of the controller.

## 2. Instructions

The processor uses the data only on documented instructions of the controller, also for transfers to other countries. The Terms of Use, this agreement and the controller's settings in the workspace are those instructions. If a law requires another use, the processor tells the controller first, unless that law forbids it. The processor tells the controller at once if it thinks that an instruction breaks data protection law.

The processor does not use the data for its own purposes, does not sell it, and does not combine it with other data except as the service needs.

## 3. Confidentiality

Everybody who can reach the data is bound to confidentiality.

## 4. Security

The processor takes the measures in Annex 2 (Article 32 GDPR). It may improve them but may not lower the level of protection.

## 5. Other processors

The controller gives general permission to use the processors in Annex 3. The processor tells the controller by email at least 30 days before it adds or replaces one. The controller can object within that time for good reasons of data protection. If no solution is found, the controller can end the contract.

The processor binds each of them by contract to the same duties as in this agreement, and is liable to the controller for what they do.

## 6. Help for the controller

The processor helps the controller, as far as the nature of the processing allows:

- to answer requests of people about their rights; requests that reach the processor are passed on without delay
- with security, impact assessments and prior consultation of an authority (Articles 32 to 36 GDPR)

The processor cannot open encrypted content. The controller does this with its own keys.

## 7. Breaches

The processor tells the controller without undue delay, and at the latest 48 hours after it learns of a breach of the controller's personal data. The message says what happened, which data and people are concerned, what may follow, and what has been done. Missing details follow later.

## 8. End of the contract

The controller can export or request its data until 30 days after the end. The processor then deletes the data. Copies in encrypted backups disappear after at most 35 more days. Data that a law requires the processor to keep is blocked for other uses.

## 9. Proof and audits

The processor gives the controller the information that shows that it follows this agreement. The controller, or an auditor bound to confidentiality, can check this once a year after 30 days' notice, and at any time after a breach or when an authority asks. Each side pays its own costs.

## 10. Transfers to other countries

If the controller is subject to the GDPR and sends data to the processor in a country without an adequacy decision, the **standard contractual clauses** of Decision (EU) 2021/914 are part of this agreement:

- Module Two applies if the controller is a controller, and Module Three if it is itself a processor.
- Clause 7 (docking clause) applies.
- Clause 9(a): Option 2, general permission, 30 days.
- Clause 11(a): the optional text does not apply.
- Clause 17: Option 1, the law of [EU MEMBER STATE]. Clause 18(b): the courts of the same country.
- Annex I and Annex II of the clauses are Annexes 1 and 2 below. The list of sub-processors is Annex 3.
- The authority in charge is the one that Clause 13 names for the controller.

For data under the UK GDPR, the UK International Data Transfer Addendum (version B1.0) applies as well. For data under the Swiss Data Protection Act, the clauses apply with that Act and the Swiss authority in place of the GDPR and the EU authority.

If the clauses and this agreement differ, the clauses count.

## 11. Liability

The liability rules of the Terms of Use apply between the two sides. They do not limit the rights that people have under the GDPR or the standard contractual clauses.

## Annex 1: The processing

- **Controller:** the organization named in the workspace, with its contact address there.
- **Processor:** Taha Asadullah, [POSTAL ADDRESS], Lahore, Pakistan, [PRIVACY EMAIL].
- **Purpose and nature:** receiving, storing, transmitting and managing reports about security problems.
- **People concerned:** members of the controller's team, invited persons, researchers and other reporters, and people whose data appears in a report.
- **Data that the processor can read:** names, email addresses, roles, actions with their time, affected systems, severity and status of reports, size and type of files, repository details, contact address.
- **Data that the processor cannot read:** title, text, files, file names and messages of reports.
- **Special categories:** not intended. If they appear in a report, they are encrypted.
- **Frequency and duration:** continuous, until the end of the contract and the periods in section 8.

## Annex 2: Security measures

- Encryption of reports, messages and files in the browser (OpenPGP) before they are sent. The processor does not hold the private keys in readable form.
- Encrypted connections (TLS).
- Passwords as Argon2id hashes; secrets for two-step sign-in and connected services encrypted in the database.
- Separation of organizations by forced row-level security in the database.
- Roles and permissions in the workspace; a fresh second factor for sensitive actions; limits on repeated wrong passwords and codes.
- A log of actions whose entries are chained by hashes, so that a change is noticed.
- Automatic tests, checks of software parts for known weaknesses, and protected changes to the program.
- Alerts about errors without personal content.
- [ONLY WHEN SWITCHED ON] Encrypted backups several times a day, kept for up to 35 days, each tested by a restore.

## Annex 3: Other processors

- **Vercel Inc.**, United States: runs the website and the program; the program runs in Singapore.
- **Neon**, [CONFIRM CONTRACTING COMPANY], United States: database in Singapore.
- **Cloudflare, Inc.**, United States: storage of encrypted files, check that a visitor is human.
- **Google**, [CONFIRM CONTRACTING COMPANY]: sending of emails.
- **GitHub** and **Slack**: only if the controller connects them.
