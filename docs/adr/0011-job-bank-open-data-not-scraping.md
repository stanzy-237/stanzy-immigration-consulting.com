# Job postings come from Job Bank open data, never from scraping

Stanzy Jobs needs Canadian job postings. Job Bank's terms of use forbid robots, scrapers, crawlers and AI tools on the site, and an account used that way can be suspended.

We decided to import Employment and Social Development Canada's monthly open data file of Job Bank postings (open.canada.ca, Open Government Licence – Canada, which allows commercial use). Our server never fetches a Job Bank page. The full text of a posting reaches Stanzy only from its User: pasted, shared from their phone, or sent by the Extension Stanzy Jobs when they select or copy it themselves.

The open data file has the title, CNP 2016 and 2021 codes, place, salary, hours and date of each posting, but not its description, its employer's name, how to apply, or whether foreign candidates are welcome. So the imported list is for finding jobs by CNP, place and pay; a CV pour une offre always starts from the posting's text, which the User brings. The file is published once a month, so a posting can be weeks old.
