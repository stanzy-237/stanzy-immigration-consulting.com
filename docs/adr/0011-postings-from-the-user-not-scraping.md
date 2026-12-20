# Job postings reach Stanzy only from their User, never from scraping

Stanzy Jobs turns a job posting into a CV pour une offre and a Lettre de motivation. Job Bank's terms of use forbid robots, scrapers, crawlers and AI tools on the site, and an account used that way can be suspended; other job sites have similar terms.

We decided that our server never fetches a job site's page, and that Stanzy keeps no job list of its own. The text of a posting reaches Stanzy only from its User: selected or copied on any job site and sent by the Extension Stanzy Jobs, pasted, or shared from their phone.

We considered importing ESDC's monthly open data file of Job Bank postings (open.canada.ca, Open Government Licence – Canada) to run a job board. We dropped it: the file has the title, CNP codes, place, salary, hours and date of each posting, but not its description, its employer, how to apply, or whether foreign candidates are welcome, and it is a month old. A list without those can't feed a CV, so the effort goes to the extension instead.
