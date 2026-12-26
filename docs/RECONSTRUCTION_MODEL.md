# Provincial restoration

Each governorate carries one physical ledger in whole USD. The original stock
plus commissioned assets caps outstanding damage. Completed repairs reduce
outstanding damage by the smaller of the requested and outstanding amounts.
An excess repair request does not create new construction. New damage can
affect repaired assets, so cumulative repair flows can exceed opening damage.

The functional recovery index runs from zero to one. The existing project
benefit is the amount actually repaired divided by pre-project damage, capped
at the remaining room on the index. With zero outstanding damage there is no
repair benefit. Independent service changes never write physical dollars.

For Aleppo the opening loss of $30.86B falls to $30.06B after an $800M repair.
The index rises from 48% to about 50.59%. All 14 current strategic repairs
together restore $4.44B of $108.206B in the absence of other changes.

Legacy migration recognizes a completed baseline project with unchanged damage.
It applies only the physical correction, once. For an ambiguous altered balance
it preserves the amount and starts the new flow counters at zero. The original
save should be retained separately. The ledger records USD asset values, while
the project's invoice and restricted grant funding remain separate cash flows.

Run `npm run test:capital` for arithmetic, grant restrictions, forecast
consistency, repeat orders, new damage and save round trips.
