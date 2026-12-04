---
name: artifact-to-app-migration
description: Use when converting a self-contained Claude artifact (single HTML page) into a production application: inventory features, research three options per group, map dependencies and tech stack, recommend an architecture.
---

# Artifact to Application: Architecture Options and Recommendation

A Claude artifact is a self-contained page hosted on Claude's side. Some of what it does is provided by the Claude runtime, not by the page. This skill produces an **architecture recommendation document** for moving it to your own hosting. The document presents researched options with trade-offs, shows how the features and technologies depend on each other, and says which architecture fits best and why. The decision belongs to the owner, so the output informs a choice and does not make it.

Work in this order and do not skip ahead:
1. Inventory every feature
2. Gather requirements and constraints
3. Research three viable options per feature group
4. Determine how features connect, what depends on what, and how the options form a tech stack
5. Compose candidate architectures from compatible options
6. Evaluate, then write the recommendation

## Ground rules
- Do not propose solutions during the inventory. Record what exists and what each feature needs.
- Research current information before describing any option (see Phase 3). Do not write option details from memory.
- State a recommendation, with the conditions under which a different option would win. Mark assumptions clearly.
- Mark every vendor-specific claim (identity provider settings, host features, pricing, limits) as verified, with its source, or unverified.
- The Claude workspace usually cannot reach cloud providers (network allowlist). Note in the document who would run the deployment: a connected host connector, the owner's CLI or CI, or Claude Code on their machine.

## Phase 1. Inventory every feature
**Note: start from the vision.** Before listing features, record the project's vision and purpose: what problem it solves, who it is for, and the user stories or jobs-to-be-done behind it (for example "as a finance analyst, I need to export monthly totals"). Capture personas, success measures, and any expected data volume, growth and reporting needs. The artifact shows what was built, not necessarily why. Ask the owner, or read any briefs, tickets or notes they provide, and write down what you could not learn. Tie each feature to the user story it serves, and flag features with no story, since they may not need to be migrated. Every later choice, especially data storage, depends on this purpose, so options scored before the vision is known must be re-scored once it is.

Read the HTML/JS and list every feature and dependency. Mark each RUNTIME item that depends on the Claude platform and will stop working off-platform.

| Look for | Record |
|---|---|
| Calls to Claude from the page (RUNTIME) | Prompts, data sent, expected volume |
| Connector/MCP access (RUNTIME) | Systems touched, read or write, whose credentials |
| Artifact database or persisted data (RUNTIME) | Schema, volume, who reads and writes each record |
| File uploads (RUNTIME) | Types, sizes, sensitivity, retention |
| localStorage / sessionStorage | Preference only, or real application data |
| fetch/XHR to third-party APIs | Endpoints; any keys embedded in client code |
| CDN scripts, fonts, images | Sources, versions, licenses |
| Forms and user input | What is validated and where |
| Implicit users, roles, ownership | Who sees or edits what |
| Sharing and link access | Public, org-only or per-user |
| Real-time or scheduled behavior | Polling, push, timers, background work |

Give each feature an ID (F1, F2, ...). Group the features into **feature groups** (for example identity and access, data, integrations, AI features, files, real-time, public surface, admin). Feature groups are the unit of analysis from here on.

## Phase 2. Requirements and constraints
Gather these before researching options. Ask the owner, and record anything unanswered as an open question.
1. Users: public, internal-only, or both? Expected scale and growth?
2. Identity provider in use (name it), and who administers groups?
3. Data classification (public, internal, confidential, regulated) and residency rules.
4. Availability, latency and recovery expectations.
5. Existing cloud, host, tooling, languages and team skills; deployment access available.
6. Budget range and who owns operations after launch.
7. Who pays for and holds credentials for Claude and connector use after migration?
8. Reporting and analytics needs: who will query the data, with what tools, how often, and over how much history?

## Phase 3. Research three viable options per feature group
For **each feature group, research and present three viable options**. They should be meaningfully different approaches, not three vendors of the same thing, unless the owner's constraints leave only that choice. If fewer than three are viable, present the ones that are and explain what ruled out the rest. If more than three are viable, present the three that best span the trade-offs and list the others in one line.

**How to research**
- Use web search and fetch for current vendor documentation, pricing pages and limits. Run separate searches for each option; a combined query returns shallow results.
- Prefer official documentation over blogs and aggregators. Prefer recent sources, and note the date of anything time-sensitive such as pricing.
- Check each option against the Phase 2 constraints (identity provider, residency, scale, budget, languages) before including it.
- Record the source URL for every claim you rely on. Anything you could not confirm is marked unverified.

**What to record for each option**

| Option | How it works | Fits when | Costs and risks | Language, runtime and interface requirements | Constraints it imposes on other groups | Sources |
|---|---|---|---|---|---|---|

The last columns feed Phase 4. For example, choosing an identity provider constrains the authorization model, and choosing serverless functions constrains real-time options and runtime languages.

**Starting points by feature group** (use for ideas, not as fixed answers)
- **Identity and access:** managed identity provider via OIDC (authorization code flow with PKCE) or SAML; embedded auth library with the app's own user table; hosted auth service from a platform vendor. Also consider the authorization model (roles from IdP groups, app-managed roles, per-record ownership rules), sessions (server-side cookies or short-lived tokens) and provisioning (SCIM, manual, just-in-time).
- **Internal-only access behind an enterprise IdP (for example Okta):** the IdP is an identity provider, not a network firewall. Typical approaches: an identity-aware proxy or access gateway; a cloud load balancer with OIDC authentication; an authenticating reverse proxy; a zero-trust access product that accepts the IdP; app-level OIDC only with the app on a private network. Also consider network placement (private subnets, private connectivity, allowlisting). Compare on who administers it, how identity reaches the app (signed assertion vs headers), audit logging, lockout behavior and host support.
- **Data:** weigh at least these three families against each other, then add others only if the purpose calls for them:
  1. **Relational database (RDBMS):** structured data, transactions, joins, constraints.
  2. **NoSQL:** document, key-value, wide-column or graph stores, chosen by access pattern.
  3. **Analytical data warehouse (for example Amazon Redshift):** large-scale reporting and analytics over history. A warehouse is built for analytical queries, not as the transactional backend of an application; verify this against current vendor docs for the product under consideration.
  A hybrid is also an option: an operational database for the application plus a warehouse fed from it for reporting. Present it as a variant, not a fourth family.

  **Required data comparison table.** Fill in one row per family, using researched, sourced figures where numbers are given, and the project's vision and user stories to interpret each factor. Start from the pre-filled baseline below, then refresh every figure against current vendor docs and revise every cell the project's purpose changes. The baseline uses AWS services as the reference stack (Aurora or RDS PostgreSQL, DynamoDB, Redshift). If the owner is on another cloud, replace the products and keep the factors. Cells marked (judgment) are unsourced assessments; keep that mark until you have evidence.

  | Factor | RDBMS (e.g. Aurora / RDS PostgreSQL) | NoSQL (e.g. DynamoDB) | Analytical warehouse (e.g. Redshift) |
  |---|---|---|---|
  | Cost | On-demand and reserved instance pricing. Charges for storage, I/O and compute; serverless variants change only the instance part. Steady and predictable for a modest app. | On-demand mode charges per read and write request; the alternative is provisioned capacity. Very low at low traffic and tracks usage closely, but rises with item size and access patterns. | Entry prices at time of writing: provisioned from about $0.543 per hour, serverless from about $1.50 per hour (entry figures, not typical bills). Serverless bills no compute when no queries run; storage is billed separately. Usually the most expensive for a small app. |
  | Scale | Serverless capacity ranges from 0.5 to 256 capacity units (about 2 GiB memory each); a limitless option exists for scaling past a single instance's write and storage limits. Strong vertical scaling; horizontal scaling takes extra effort. | Partitions are managed by the service and there are no predefined storage limits, but each item is capped at 400 KB. Scales horizontally with little tuning, only for access patterns the keys were designed around. | Scales to petabytes and thousands of concurrent users. Built for large scans and aggregates, not many small lookups. |
  | Likely pool of users | Ordinary application users and concurrent sessions. Anyone who knows SQL can query it and BI tools connect easily. Largest talent pool of the three. (judgment) | Very large numbers of end users doing simple key lookups. Few analysts can query it directly, and good design needs engineers who know the modeling style. Smaller talent pool. (judgment) | Analysts, BI users and scheduled reports, not end users clicking through an app. Moderate talent pool, mostly data engineers. (judgment) |
  | Feasibility of integration | Easiest fit with most web frameworks and ORMs, and with identity and per-record ownership rules (judgment). Aurora data can reach Redshift within seconds through a zero-ETL feature. | Simple use from serverless functions through SDKs. Transactions need the low-level API. A zero-ETL integration with Redshift allows analysis without a pipeline. Joins and ad hoc reporting are hard. | Works with existing BI tools. Feeding it from an operational source usually means building a data pipeline. Poor as an application's direct backend. |
  | Fit to access patterns | Transactions, joins, constraints, flexible queries. | Known, predictable key-based reads and writes at very high volume. | Built for data warehousing, not fast transactional systems; AWS itself points to relational or NoSQL databases for those. Updates and deletes exist, but it is designed primarily for append-only queries. |
  | Consistency and integrity | Full transactions and enforced constraints. | Strongly or eventually consistent reads (check per use). Integrity rules mostly live in application code. | Keys exist for query planning, not enforcement. Data must follow a defined schema. |
  | Operational burden, backup, residency | Managed service, but you tune instances, indexes and capacity ranges. Residency follows the chosen region (judgment). | Least operational work. Backups are billed features; point-in-time recovery is billed continuously until turned off. | Managed, with capacity and cost controls to set (for example caps on compute hours per day, week or month). Adds a pipeline to maintain. |

  **Reading the baseline.** The relational option is the safe default for an application backend. NoSQL wins when access patterns are simple, known in advance and extremely high volume. A warehouse earns its place only when reporting over large history is a real requirement, and then as a complement fed from the operational database, not a replacement. The common answer is a hybrid, with the warehouse added only if the user stories demand analytics.

  **Baseline sources (checked 2026-12-02; refresh before use).** AWS Redshift pricing page (aws.amazon.com/redshift/pricing); AWS whitepaper "Data Warehousing on AWS", anti-patterns section (docs.aws.amazon.com/whitepapers/latest/data-warehousing-on-aws/anti-patterns.html); Amazon DynamoDB constraints and pricing pages (docs.aws.amazon.com/amazondynamodb/latest/developerguide/Constraints.html, aws.amazon.com/dynamodb/pricing/on-demand); Amazon Aurora pricing and Serverless v2 documentation (aws.amazon.com/rds/aurora/pricing, docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2.setting-capacity.html).

  Two interpretation notes. First, "likely pool of users" covers both the audience the product serves and the people and skills available to operate it; if the owner means only one, drop the other. Second, integration feasibility cannot be judged well without the project's purpose, so mark each cell as provisional until the vision and user stories from Phase 1 are known, then re-score. State which family the evidence favors for this purpose and what would change that.
- **AI features (calls to Claude):** server-side endpoint calling the Anthropic API; a managed gateway with quotas; client-side calls are not viable because the key would be exposed. Compare on per-user quotas, logging and retention, cost controls and failure fallback.
- **Integrations replacing connectors:** direct server-side API clients; an integration platform; a runtime that keeps supporting connectors. Decide whose identity is used (service account or the end user's delegated OAuth) and compare on scopes and token storage.
- **Files:** object storage with pre-signed uploads; a host's built-in storage; database-stored blobs for tiny files only.
- **Real-time and background work:** WebSockets, server-sent events or polling; in-process jobs, a job queue with workers, or scheduled functions.
- **Public surface and delivery:** static front end on a CDN versus served by the app; serverless versus containers versus long-running servers; platform-as-a-service versus managed containers versus virtual machines versus Kubernetes.
- **Secrets, observability, operations:** platform secrets versus a dedicated secrets manager; host built-ins versus a separate logging and tracing vendor; infrastructure as code or none.

## Phase 4. Determine connections, dependencies and the tech stack
After the options are proposed, work out how the features connect and how the technologies fit together. Do this for the features from Phase 1 and for the options from Phase 3.

1. **Dependency list.** For each feature, record what it depends on and what depends on it. Classify each link:
   - **Data:** reads or writes the same records or schema.
   - **Identity:** needs to know who the user is or what they may do.
   - **Runtime:** calls another component or service while handling a request.
   - **Ordering:** must be built, migrated or deployed before another (for example the schema before the features that read it).
   - **Network:** needs private connectivity or an allowlisted path to another component.
   - **Ownership:** a different team or vendor controls it.
2. **Dependency graph.** Draw features and feature groups as nodes and the classified links as edges. Mark shared components that many features depend on (usually identity, the database and secrets).
3. **Critical path and coupling hot spots.** Identify the chain that must exist first and the places where a failure or change spreads widely. These decide the build order and the riskiest steps.
4. **Cross-group constraints.** Using the constraint columns from Phase 3, record which option choices rule out or favor options in other groups. Produce a compatibility table of option combinations that work together and combinations that conflict.
5. **Tech stack view.** For each plausible combination of options, arrange the choices into layers: client, edge or gateway, application, data, background and messaging, identity, platform and infrastructure, and operations (secrets, logging, deployment). For every connection between layers record the interface or protocol, the language, runtime and version compatibility, and who owns each side. Flag mismatches, such as a library that needs a runtime the host does not offer, or a managed service unavailable in the required region.
6. **Natural boundaries.** Note clusters of features that are tightly connected internally and loosely connected to the rest. These are candidates for staying together, or for separating if Phase 5 reasons support it.

## Phase 5. Compose candidate architectures
Using the compatibility table and the tech stack view, combine options into **two to four coherent candidate architectures** (for example: a single deployable monolith on a platform-as-a-service; a modular monolith plus managed services; a static front end plus API plus worker; a fuller distributed design). Do not combine options the dependency analysis showed to conflict. For each candidate include:
- A diagram and a one-paragraph description.
- The tech stack as a layered list or diagram.
- Which option was chosen for each feature group, and which dependencies the design relies on.
- Components to build, run and pay for, and who operates each.
- **Why or when to split.** A component earns its own service only for a stated reason: independent scaling, a different compliance boundary, a different runtime, independent release cycles, or a bursty or long-running worker. Use the natural boundaries from Phase 4 and show the added cost of each split (network failure modes, service-to-service auth, tracing, deployment effort) next to its benefit.
- The build and deploy order implied by the dependency graph.

## Phase 6. Evaluate and recommend
Score each candidate against criteria weighted by the owner's priorities (ask for the weights; if none are given, state the defaults you used):
- Security fit and access control strength
- Compliance and data residency fit
- Cost (build, run, operate)
- Operational burden and team skills
- Scalability and availability
- Time to launch
- Lock-in and ease of changing later
- Migration risk, including how much sits on the critical path

Before scoring, check every candidate against these baseline controls and note any it cannot meet: server-side authorization on every endpoint and record, no secrets in client code or repositories, encrypted data in transit and at rest, restorable backups, and an audit trail for access to sensitive data.

## The recommendation document
Deliver one document with these sections:
1. Summary: the recommendation in a few sentences, and the main reason.
2. Inventory and feature groups (Phase 1).
3. Requirements, constraints and open questions (Phase 2).
4. Three researched options per feature group (Phase 3).
5. Dependency map, critical path, compatibility table and tech stack view (Phase 4).
6. Candidate architectures with diagrams and stacks (Phase 5).
7. Evaluation matrix and reasoning (Phase 6).
8. Recommended architecture, and the conditions under which another candidate would be better.
9. Decisions the owner must make, with owners and deadlines if known.
10. Risks, unverified claims and assumptions.
11. Next steps: a phased build plan following the dependency order, riskiest items first, and who runs the deployment.
12. Sources: every document relied on, with dates for time-sensitive facts.

## Before handing over
- Every feature from the inventory appears in at least one feature group and in the dependency map.
- Every feature group has three researched options, or a stated reason it has fewer.
- Every candidate architecture covers every feature group, uses only compatible options, and has a stack with no unresolved mismatches.
- Vendor-specific claims are marked verified, with sources, or unverified.
- The recommendation follows from the evaluation, and the document says what would change it.