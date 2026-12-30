-- Task 2: the queue needs realtime on `orders` so two screens stay in sync.
-- Not in 0001_schema.sql because it wasn't needed until this task.
alter publication supabase_realtime add table orders;
