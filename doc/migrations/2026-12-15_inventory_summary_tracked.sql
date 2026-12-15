-- inventory_summary gets a "tracked" column (is Shopify tracking this item's inventory?), added as the LAST column
-- by rewriting the view's own current definition (so nothing else about it changes).
do $$
declare def text; new_def text;
begin
  def := pg_get_viewdef('public.inventory_summary'::regclass, false);
  def := regexp_replace(def, ';\s*$', '');
  new_def := replace(def, ' AS received_total' || E'\n' || '   FROM ', ' AS received_total,' || E'\n' || '    ii.tracked AS tracked' || E'\n' || '   FROM ');
  new_def := replace(new_def, 'p.tags, ii.cost', 'p.tags, ii.cost, ii.tracked');
  if new_def = def or position('ii.tracked AS tracked' in new_def) = 0 or position('ii.cost, ii.tracked' in new_def) = 0 then
    raise exception 'inventory_summary definition did not change as expected';
  end if;
  execute 'create or replace view public.inventory_summary as ' || new_def;
end $$;
