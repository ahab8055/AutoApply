# AutoApply
## Product Requirements Document (PRD)

**Product Name:** AutoApply  
**Product Type:** Personal AI-Powered Job Search and Application Automation Platform  
**Document Version:** 1.0  
**Status:** Initial Draft  
**Primary User:** Individual job seeker  
**Initial Usage:** Personal use

---

# 1. Product Overview

## 1.1 Introduction

AutoApply is an AI-powered job search and application automation platform designed to simplify and automate the job application process.

The platform discovers relevant job opportunities, evaluates them against the user's professional profile and master resume, calculates compatibility scores, generates tailored resumes, and automates job applications wherever supported and permitted.

AutoApply aims to reduce the time and effort required to find suitable jobs and submit applications while maintaining accuracy, consistency, and control over the information submitted.

## 1.2 Problem Statement

Job seekers often spend significant time on repetitive activities:

- Searching across multiple job platforms.
- Reviewing job descriptions individually.
- Determining whether their experience matches a position.
- Updating resumes for different job requirements.
- Filling out repetitive application forms.
- Answering similar questions across multiple applications.
- Tracking submitted applications and their statuses.

Manually performing these activities makes the job search process time-consuming and difficult to manage consistently.

AutoApply addresses these challenges through AI-assisted job matching, resume customization, reusable application information, and controlled application automation.

## 1.3 Product Vision

Build a personal job application assistant that can independently discover relevant opportunities, prepare applications, and submit them automatically when all required information is available and the application process permits automation.

The platform should only interrupt the user when information is missing, ambiguous, or requires a decision.

---

# 2. Product Goals

The primary goals of AutoApply are:

1. Automate job discovery from supported sources.
2. Identify opportunities relevant to the user's experience and preferences.
3. Provide transparent AI-powered job compatibility analysis.
4. Generate customized resumes for individual job opportunities.
5. Maintain reusable personal and professional information.
6. Automatically detect and complete supported application forms.
7. Submit applications when all validation requirements are satisfied.
8. Request user input only when necessary.
9. Maintain a centralized application history.
10. Enforce a maximum of 15 successful applications per day.

## 2.1 Success Metrics

| Metric | Target |
|---|---:|
| Maximum successful applications | 15 per day |
| Job matching | Every imported job |
| Resume tailoring | Every eligible shortlisted job |
| Application form field detection | All supported fields |
| Reusable answer matching | All confidently matched questions |
| Missing information handling | 100% routed to review |
| Duplicate application prevention | Required |
| Application submission verification | Required |
| User intervention | Only when necessary |

These targets are product objectives and will be validated during implementation and testing.

---

# 3. Target User

## 3.1 Primary User

An individual actively searching for employment who wants to automate repetitive job search and application activities.

## 3.2 User Requirements

The user should be able to:

- Maintain a comprehensive professional profile.
- Upload and manage a master resume.
- Define preferred job titles and employment conditions.
- Connect or configure supported job sources.
- Review matching opportunities.
- Access tailored resumes.
- Monitor automated applications.
- Provide missing information when requested.
- Track application outcomes.

---

# 4. Initial Job Sources

AutoApply will initially support the following sources:

| Source | Initial Scope |
|---|---|
| Career Hound | Job discovery and available resume-related integrations |
| LinkedIn | Supported job discovery and user-provided job imports |
| Wellfound | Supported job discovery and user-provided job imports |
| Manual Import | Import jobs using URLs or structured job information |

### Source Integration Requirements

- Each source must have an independent integration.
- Job information must be normalized into a common format.
- Duplicate jobs must be identified.
- Original job URLs must be preserved.
- Source-specific errors must not interrupt other integrations.
- The platform must support additional sources in the future.

**Important:** Automated access, scraping, and interactions must comply with each source's terms and applicable permissions. AutoApply must use authorized APIs, integrations, feeds, exports, or user-provided information. It must not bypass access restrictions or anti-bot protections.

Career Hound's existing resume tailoring capability should be evaluated for potential integration, but the platform must not depend on an unsupported integration.

---

# 5. Functional Requirements

## 5.1 User Authentication and Account Management

The platform must provide secure access to the user's personal workspace.

### Requirements

- Register and authenticate the user.
- Support secure login and logout.
- Allow password changes and account recovery.
- Maintain an authenticated user session.
- Protect personal and professional information.
- Provide account settings.
- Allow the user to export or delete personal information.

## 5.2 Professional Profile Management

The user must be able to create and maintain a comprehensive professional profile.

### Personal Information
- Full name.
- Email address.
- Phone number.
- Country.
- City.
- Address, where required.

### Professional Information
- Professional title.
- Years of experience.
- Professional summary.
- Technical skills.
- Soft skills.
- Employment history.
- Education.
- Certifications.
- Projects.
- Achievements.

### Professional Links
- LinkedIn profile.
- GitHub profile.
- Portfolio website.
- Personal website.

### Employment Preferences
- Preferred job titles.
- Preferred countries.
- Remote, hybrid, or onsite preference.
- Full-time, part-time, contract, or freelance preference.
- Expected salary.
- Preferred industries.
- Preferred seniority levels.

### Requirements
- All information must be editable.
- The user must be able to update individual sections.
- Information must be available for job matching and application form completion.
- The platform must distinguish verified information from unverified information.

## 5.3 Resume Management

AutoApply must provide a centralized resume management system.

### Requirements

- Upload a master resume.
- Support PDF and DOCX formats.
- Extract resume content for AI processing.
- Display extracted information.
- Allow replacement of the master resume.
- Maintain resume versions.
- Generate job-specific tailored resumes.
- Associate each tailored resume with its corresponding job.
- Allow downloading generated resumes.
- Maintain the original master resume unchanged.

### Resume Tailoring

For each eligible job:

1. Analyze the job description.
2. Identify required skills and experience.
3. Compare requirements against the master resume.
4. Select relevant existing professional experience.
5. Customize the professional summary.
6. Prioritize relevant skills.
7. Adjust experience descriptions to emphasize relevant responsibilities.
8. Generate a tailored resume.
9. Validate generated information against the original profile and resume.
10. Save the generated version against the job.

### Accuracy Requirements

- Never invent professional experience.
- Never fabricate employment history.
- Never invent skills or certifications.
- Never create false achievements or qualifications.
- Never modify employment dates.
- Preserve the factual accuracy of the master resume.

## 5.4 Job Discovery

The system must automatically retrieve job opportunities from configured and authorized sources.

### Requirements

- Run scheduled discovery operations.
- Support multiple job sources.
- Import manually supplied job URLs.
- Extract available job information.
- Normalize imported job records.
- Identify duplicate jobs.
- Record discovery timestamps.
- Preserve original source information.
- Handle unavailable or failed sources independently.

### Normalized Job Information

Each job should contain, where available:

- Job title.
- Company name.
- Job description.
- Location.
- Remote or onsite classification.
- Employment type.
- Salary range.
- Currency.
- Required skills.
- Experience requirements.
- Seniority level.
- Publication date.
- Application URL.
- Original source.

## 5.5 AI Job Matching and Analysis

Every imported job must be evaluated against the user's professional profile, resume, and employment preferences.

### Matching Criteria

| Criteria | Weight |
|---|---:|
| Technical and professional skills | 30% |
| Relevant experience | 25% |
| Job responsibilities | 20% |
| Seniority level | 10% |
| Work arrangement and location | 10% |
| Other preferences | 5% |

### Requirements

- Calculate an overall compatibility score.
- Evaluate individual matching categories.
- Identify matching skills.
- Identify missing or insufficiently demonstrated skills.
- Evaluate experience requirements.
- Identify location and employment preference compatibility.
- Generate an understandable explanation of the match.
- Store the analysis for future reference.

### Match Classification

| Score | Classification |
|---|---|
| 85–100 | Strong Match |
| 70–84 | Good Match |
| Below 70 | Low Match |

The matching score is an AI-generated recommendation, not a guarantee of hiring eligibility.

## 5.6 Job Dashboard

The platform must provide a centralized dashboard for discovering and managing opportunities.

### Dashboard Overview

Display:

- Total discovered jobs.
- Strong matches.
- Good matches.
- Low matches.
- Applications submitted.
- Applications awaiting review.
- Failed applications.
- Daily application usage.

### Job Listing

Each job card should display:

- Job title.
- Company.
- Location.
- Employment type.
- Remote classification.
- Salary information, when available.
- Match score.
- Matching skills.
- Missing skills.
- Discovery date.
- Application status.

### Job Actions

The user should be able to:

- View job details.
- Open the original job listing.
- View AI matching analysis.
- Generate a tailored resume.
- Prepare an application.
- Apply automatically when eligible.
- Mark a job as ignored.
- Save a job for later.

## 5.7 Application Profile and Reusable Answers

AutoApply must maintain reusable answers to common job application questions.

### Requirements

- Store answers to recurring questions.
- Associate answers with recognizable question types.
- Support text, boolean, date, number, and selection-based answers.
- Allow answers to be edited.
- Allow answers to be marked as verified.
- Reuse verified answers when appropriate.
- Maintain the relationship between questions and saved answers.

### Example Questions

- What is your current job title?
- How many years of experience do you have?
- What is your expected salary?
- What is your notice period?
- Are you available for remote work?
- What is your LinkedIn profile?
- What is your portfolio URL?
- Are you authorized to work in the specified country?
- Will you require visa sponsorship?

### Important Requirements

- The platform must not guess answers to legal, immigration, work authorization, demographic, or other sensitive questions.
- Ambiguous questions must be sent for user review.
- Existing answers must not be reused if they do not accurately address the question.
- The user must be able to review and update stored answers.

## 5.8 Application Form Detection

The platform must inspect supported job application forms and identify their fields.

### Requirements

- Detect text inputs.
- Detect email and phone fields.
- Detect dropdowns and selection fields.
- Detect radio buttons and checkboxes.
- Detect file upload fields.
- Identify mandatory fields.
- Identify optional fields.
- Identify application-specific questions.
- Match detected fields against saved profile information.
- Match questions against reusable answers.
- Assign confidence levels to detected mappings.

### Field Processing

Each detected field must be assigned one of the following states:

- Automatically fillable.
- Requires user review.
- Missing information.
- Unsupported field.
- Completed.

The system must not assume that two similarly worded questions always require identical answers.

## 5.9 Application Review Queue

The platform must request user input only when necessary.

### Review Triggers

- Required information is missing.
- A question is ambiguous.
- Multiple possible answers exist.
- A saved answer is outdated or unverified.
- The platform cannot confidently identify a field.
- A question requires a personal decision.
- A supported application process cannot safely continue.

### Requirements

- Display the job and company.
- Display the original application question.
- Show any suggested answer.
- Explain why review is required.
- Allow the user to provide or correct an answer.
- Save approved answers for future reuse when appropriate.
- Resume the application process after required information is supplied.

### Review Statuses

- Pending.
- In Progress.
- Answered.
- Dismissed.

## 5.10 Automatic Job Application

AutoApply must submit applications automatically when all required information and validation conditions are satisfied.

### Application Process

1. Identify an eligible job.
2. Confirm that the job has not already been applied to.
3. Check the daily application limit.
4. Open the supported application page.
5. Inspect application fields.
6. Match fields with profile information and saved answers.
7. Identify missing or uncertain information.
8. Route incomplete applications to the review queue.
9. Generate or retrieve the tailored resume.
10. Upload the correct resume.
11. Fill supported application fields.
12. Validate mandatory fields.
13. Confirm that all answers are appropriate.
14. Submit the application.
15. Verify the submission result.
16. Record the application status and available confirmation details.

### Automatic Submission Conditions

An application may be submitted automatically only when:

- The application source permits the interaction.
- The application form is supported.
- All mandatory fields are completed.
- Required information is accurate.
- All sensitive or legal answers have been explicitly verified.
- No unresolved review items remain.
- The application has not already been submitted.
- The daily application limit has not been reached.

### Submission Restrictions

The system must stop and request user intervention when:

- CAPTCHA or anti-bot verification appears.
- An authentication challenge prevents authorized access.
- A required field cannot be identified.
- An application requires an unsupported interaction.
- A mandatory answer is missing or uncertain.
- The submission result cannot be verified.

The platform must never bypass CAPTCHA, access controls, or other security restrictions.

## 5.11 Daily Application Limit

AutoApply must enforce a maximum of 15 successful applications per calendar day.

### Requirements

- Default daily limit: 15.
- Count successful submissions only.
- Prevent concurrent processes from exceeding the limit.
- Reserve an application slot before beginning a submission.
- Release the reservation if the application fails before submission.
- Handle uncertain submission results without blindly retrying.
- Maintain daily application statistics.
- Use Asia/Karachi as the initial daily quota timezone.
- Store event timestamps consistently.

The daily limit must be enforced centrally, not only through automation workflow settings.

## 5.12 Application Tracking

Every application must be recorded and accessible through a centralized application history.

### Requirements

Store:

- Job title.
- Company.
- Original job URL.
- Application date.
- Submitted resume.
- Application status.
- Submission confirmation.
- Relevant application notes.
- Error details, if applicable.

### Application Statuses

- Discovered.
- Matched.
- Shortlisted.
- Ready.
- Review Required.
- Processing.
- Applied.
- Failed.
- Interview.
- Rejected.
- Withdrawn.

### Requirements

- Allow manual status updates.
- Display application history.
- Allow filtering by company, date, and status.
- Prevent duplicate applications.
- Maintain a timeline of important application events.

## 5.13 Notifications and Alerts

The platform should provide notifications for important events.

### Notification Events

- New strong job matches.
- Application submitted successfully.
- Application requires user review.
- Application failed.
- Daily application limit reached.
- Job discovery process failed.
- Automation requires attention.

Notifications should be available through the dashboard. Additional notification channels may be considered in future releases.

## 5.14 Automation Monitoring

The platform must provide visibility into background automation processes.

### Requirements

- Display workflow execution history.
- Display execution status.
- Display processing timestamps.
- Record failed operations.
- Capture meaningful error messages.
- Support safe recovery from failed operations.
- Prevent duplicate submissions during retries.
- Provide a global automation pause and resume control.

---

# 6. Application Automation Rules

The following rules are mandatory for the platform.

| Rule | Requirement |
|---|---|
| Daily application limit | Maximum 15 successful submissions |
| Duplicate prevention | Never submit the same application twice |
| Resume accuracy | Never fabricate professional information |
| Answer accuracy | Never guess missing answers |
| Sensitive questions | Require verified user information |
| Review process | Stop when required information is uncertain |
| Submission verification | Record only verified submission outcomes as successful |
| Retry handling | Never blindly retry an uncertain submission |
| Source compliance | Respect platform terms and authorized access |
| Automation control | User can pause all automated operations |

---

# 7. User Interface Requirements

## 7.1 Main Navigation

The application should include:

1. Dashboard.
2. Jobs.
3. Applications.
4. Review Queue.
5. Resumes.
6. My Profile.
7. Saved Answers.
8. Job Sources.
9. Automation Logs.
10. Settings.

## 7.2 Dashboard

The dashboard should provide a quick overview of the user's job search activity, including:

- Job discovery statistics.
- Match distribution.
- Recent job opportunities.
- Recent applications.
- Pending reviews.
- Daily application usage.
- Automation status.

## 7.3 Job Details

The job details screen should include:

- Complete job description.
- Company and location information.
- Match score and explanation.
- Matched and missing skills.
- Resume tailoring status.
- Application readiness.
- Application history.

## 7.4 Application Details

The application details screen should display:

- Job information.
- Selected resume.
- Application fields.
- Submitted answers.
- Application timeline.
- Submission result.
- Any associated review requests.

---

# 8. Non-Functional Requirements

## 8.1 Security

- Protect personal and professional data.
- Secure authentication and sessions.
- Encrypt sensitive credentials and secrets.
- Restrict access to private resumes and generated documents.
- Prevent unauthorized API access.
- Avoid exposing passwords, authentication cookies, or tokens in logs.

## 8.2 Reliability

- Background processes must handle failures gracefully.
- Failed job sources must not interrupt other sources.
- Application submissions must be tracked accurately.
- Duplicate prevention must be enforced.
- Automation must support safe recovery.

## 8.3 Performance

- Dashboard pages should load efficiently.
- Job matching should support background processing.
- Resume generation should not block other platform operations.
- Large job discovery operations should be processed incrementally.

## 8.4 Scalability

The initial product is designed for one primary user, but its data structures and integrations should allow additional users and job sources to be supported in the future.

## 8.5 Data Management

- Maintain a master resume separately from tailored resumes.
- Preserve job discovery records.
- Store application history.
- Maintain reusable answers.
- Track AI-generated content and its associated job.
- Support data export and deletion.

---

# 9. MVP Scope

The MVP will focus on delivering the complete job discovery-to-application workflow.

## 9.1 P0: Must Have

| Module | P0 Features |
|---|---|
| Authentication | Secure account access |
| Profile | Personal and professional profile management |
| Resume Management | Master resume upload, parsing, and storage |
| Job Sources | Initial source integrations and manual import |
| Job Discovery | Job retrieval, normalization, and deduplication |
| AI Matching | Compatibility scoring and explanations |
| Dashboard | Job listings, match scores, and statistics |
| Resume Tailoring | Job-specific resume generation |
| Saved Answers | Reusable profile and application answers |
| Form Detection | Application field identification |
| Review Queue | Missing and uncertain information handling |
| Auto Apply | Supported application form completion and submission |
| Daily Limit | Maximum 15 successful applications per day |
| Application Tracking | Application history and status management |
| Automation Monitoring | Execution history, error handling, and pause control |
| Security | Secure handling of personal data and credentials |

## 9.2 Out of Scope for MVP

The following features are not required for the initial release:

- Public multi-user SaaS registration.
- Subscription and billing management.
- Team collaboration.
- Mobile applications.
- Browser extensions.
- Advanced interview preparation.
- Automated interview scheduling.
- Automated recruiter messaging.
- Automated salary negotiation.
- Predictive hiring probability.
- Advanced analytics and reporting.
- Additional job platforms beyond the initial sources.
- Automatic monitoring of every employer's application status.

---

# 10. Key User Workflows

## 10.1 Initial Setup

1. User creates an AutoApply account.
2. User completes their professional profile.
3. User uploads their master resume.
4. System extracts resume information.
5. User reviews and verifies extracted information.
6. User configures job preferences.
7. User adds reusable application answers.
8. User configures supported job sources.
9. User enables automation.

## 10.2 Job Discovery and Matching

1. Scheduled discovery starts.
2. System retrieves available job records from authorized sources.
3. Job information is normalized.
4. Duplicate jobs are removed.
5. AI analyzes each job against the user's profile.
6. Compatibility scores are calculated.
7. Jobs appear in the dashboard.
8. Strong and good matches are prioritized.

## 10.3 Resume Tailoring

1. User selects a suitable job or automation selects an eligible match.
2. System retrieves the master resume.
3. AI analyzes the job requirements.
4. Relevant existing experience and skills are selected.
5. A tailored resume is generated.
6. The generated resume is validated.
7. The tailored resume is saved against the job.

## 10.4 Automatic Application

1. System selects an eligible job.
2. System checks the daily application limit.
3. System opens the supported application form.
4. Application fields are detected.
5. Existing profile answers are matched.
6. Missing or uncertain answers are identified.
7. If review is required, the application is paused.
8. Otherwise, the form is completed.
9. The tailored resume is uploaded.
10. Mandatory fields are validated.
11. The application is submitted.
12. Submission is verified.
13. Application history is updated.

## 10.5 User Review

1. User receives a pending review item.
2. User opens the review queue.
3. System displays the original question.
4. System displays a suggested answer, if available.
5. User provides or confirms the correct answer.
6. The answer is saved when appropriate.
7. The application resumes from its safe processing stage.

---

# 11. Error Handling and Recovery

AutoApply must handle the following scenarios:

| Scenario | Expected Behavior |
|---|---|
| Job source unavailable | Record failure and continue other sources |
| Duplicate job found | Ignore duplicate or update existing record |
| Resume parsing fails | Notify user and request another file |
| AI matching fails | Record error and retry safely |
| Resume generation fails | Keep job available and report failure |
| Application page unavailable | Mark application as failed or paused |
| Missing required answer | Send to review queue |
| CAPTCHA appears | Stop and request user intervention |
| Daily limit reached | Pause new submissions |
| Submission response times out | Verify submission before any retry |
| Duplicate application detected | Stop submission |
| Unsupported form | Request manual handling |

---

# 12. MVP Acceptance Criteria

The MVP will be considered functionally complete when:

1. A user can create an account and configure a professional profile.
2. A master resume can be uploaded and parsed.
3. Jobs can be imported from authorized sources or manually.
4. Duplicate jobs are identified.
5. Each job receives a compatibility score and explanation.
6. A tailored resume can be generated for an eligible job.
7. Generated resumes preserve factual accuracy.
8. Application forms can be inspected on supported application pages.
9. Saved answers can be reused accurately.
10. Missing and uncertain answers are routed to the review queue.
11. Supported applications can be completed and submitted automatically.
12. Applications with unresolved mandatory questions are not submitted.
13. Successful submissions are verified and recorded.
14. The platform never exceeds 15 successful applications per day.
15. Duplicate applications are prevented.
16. Automation errors are recorded and visible.
17. The user can pause and resume automation.
18. All application and resume information remains accessible through the dashboard.

---

# 13. Future Enhancements

Potential future improvements include:

- Additional job source integrations.
- More advanced AI matching and personalization.
- Employer-specific application integrations.
- Application status monitoring.
- Interview preparation based on individual job descriptions.
- AI-generated cover letters.
- Recruiter communication assistance.
- Job market insights.
- Application performance analytics.
- Multi-user support.
- Mobile-friendly application management.

---

# 14. Product Principles

AutoApply must follow these principles throughout development:

1. **Accuracy over volume:** Submitting fewer accurate applications is preferable to submitting incorrect ones.
2. **Automation with control:** Automate repetitive tasks without removing user control.
3. **Truthful representation:** Never fabricate qualifications or professional achievements.
4. **Minimal interruption:** Request user input only when necessary.
5. **Transparency:** Make AI decisions and application statuses understandable.
6. **Reliability:** Never report an application as successful without sufficient submission confirmation.
7. **Compliance:** Respect job platform policies, privacy requirements, and application security controls.

---

# 15. Final MVP Definition

AutoApply's MVP is a personal AI-powered job application automation platform that discovers relevant jobs from authorized sources, analyzes compatibility against the user's professional profile, generates truthful tailored resumes, identifies and completes supported application forms using verified information, requests user input only when necessary, and tracks successfully submitted applications.

The initial system will support a maximum of 15 successful applications per day, with duplicate prevention, submission verification, and user-controlled automation.

**The core MVP workflow:**

Job Discovery → Job Matching → Resume Tailoring → Application Form Detection → Answer Matching → User Review When Necessary → Automatic Submission → Application Tracking.