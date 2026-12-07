# Domain and launch

Project manager, after "Payment Verified · Request #<ID>":
1. Recheck the approved domain with RDAP (a 404 from the registry's RDAP server means available). If it's taken or the price changed, stop and have client ops get the client's OK.
2. Ask the owner for approval to buy, then register it, or coordinate DNS if the client already owns it.
3. Point it at the same standalone demo site (no migration). Post "Domain Ready · Request #<ID>".

Builder, after "Domain Ready":
1. Switch the site to the domain, issue SSL, turn noindex off, and remove the private preview branding.
2. Set the form recipient to the client's approved email. Connect Analytics and Search Console with the client's authorization.
3. Run launch QA on the live domain at all three widths. Post "Launched · Request #<ID>".
