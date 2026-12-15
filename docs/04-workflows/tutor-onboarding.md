# Tutor onboarding workflow

Tutor onboarding is separate from applying to an individual tutoring offer.

The database record is TutorApplication, linked to User. Current status enum values:
- DRAFT
- SUBMITTED
- UNDER_REVIEW
- APPROVED
- REJECTED

EducationStatus values:
- NONGRADUATE
- GRADUATE

Related records include TutorApplicationSubject, TutorApplicationGrade, TutorApplicationPreferredGrade, TutorApplicationExcludedSubject, TutorDocument and TutorAvailability.

Do not conflate this process with OfferApplication, which links a TelegramSubscriber to a specific TutoringOffer. Exact onboarding actions, required fields, review permissions and status transitions need a dedicated code-path audit.
