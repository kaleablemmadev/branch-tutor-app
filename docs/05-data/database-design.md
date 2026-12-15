# Database design baseline

PostgreSQL on Neon, accessed by the web app through Node pg. Shared with Telegram bot. SQL is issued directly from server-side code.

Entity groups: identity (User, TelegramSubscriber, Parent and auth tokens); organizations (Organization, OrganizationMember, signup/subscription); offers (TutoringOffer, subjects, location/curriculum); applications (OfferApplication, ExternalTutorApplication, TutorApplication, Application); parent workflows (ParentRequest, ParentChild, ParentTutorShare, feedback/notifications); placement (Assignment, PlacementOutcome); governance (AuditEvent and notification preferences/records).

Primary/unique keys, foreign keys, check constraints and indexes are present. Do not infer every logical relationship has a foreign key. Full schema audit required before an authoritative ER diagram.
