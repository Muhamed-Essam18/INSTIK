-- Spec 16 database guards, in the style of creator_earnings_triggers. The service enforces these rules too; the triggers keep them true
-- for any code outside the app.

-- A source switch is history: no change, no exception (reuses the function from spec 11).
CREATE TRIGGER "RevenueSourceSwitch_append_only"
BEFORE UPDATE OR DELETE ON "RevenueSourceSwitch"
FOR EACH ROW EXECUTE FUNCTION "refuse_history_change"();

-- A closed month's Stripe lines never change (reuses the closed-month guard from spec 11, which reads NEW/OLD."month").
CREATE TRIGGER "RevenueLine_closed_month"
BEFORE INSERT OR UPDATE OR DELETE ON "RevenueLine"
FOR EACH ROW EXECUTE FUNCTION "refuse_closed_month_change"();
