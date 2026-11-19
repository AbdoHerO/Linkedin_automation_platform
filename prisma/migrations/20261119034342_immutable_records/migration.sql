-- Approvals and publishing attempts are immutable records: the application never deletes them.
-- Status transitions (UPDATE) remain allowed. An operator can permit an intentional hard delete
-- (e.g. full account removal) inside a transaction with: SET LOCAL app.allow_hard_delete = 'on';
CREATE TRIGGER approval_no_delete
BEFORE DELETE ON "Approval"
FOR EACH ROW EXECUTE FUNCTION block_delete();

CREATE TRIGGER publishing_attempt_no_delete
BEFORE DELETE ON "PublishingAttempt"
FOR EACH ROW EXECUTE FUNCTION block_delete();
