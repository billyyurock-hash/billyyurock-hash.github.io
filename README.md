# Billy Yu — personal website

A small Jekyll site hosted free on GitHub Pages at https://billyyu.net (DNS on Cloudflare; the old https://billyyurock-hash.github.io address redirects there).

## What's where

| To change… | Edit |
| --- | --- |
| Name, email, LinkedIn, site description, menu | `_config.yml` |
| Home page | `index.html` |
| About page | `about.md` |
| Project cards | `_data/projects.yml` (`featured: true` puts one on the home page) |
| Resume download | replace `assets/files/William-Yu-Resume.pdf` |
| Contact page | `contact.html` (form logic: `assets/js/contact.js`) |
| Colors and fonts | the variables at the top of `assets/css/site.css` |
| Headshot | replace `assets/img/headshot.jpg` |

## Updating your resume

The Resume link in the menu, the footer, the home page and the About page all download
`assets/files/William-Yu-Resume.pdf`.

1. In Word, open your resume and choose **File → Save As… → PDF**.
2. Check the PDF has no phone number or anything else you don't want public: anyone can download it.
3. Save it over `assets/files/William-Yu-Resume.pdf` (same name), then publish (below).

## Previewing on your Mac

The Ruby that comes with macOS is too old, so the easiest way is Docker:

```bash
docker run --rm -it -p 4000:4000 -v "$PWD":/site -w /site ruby:3.3 bash -c "bundle install && bundle exec jekyll serve --host 0.0.0.0 --livereload"
```

Then open http://localhost:4000. Run it from this `website` folder. Press Ctrl+C to stop.
(On a network that inspects HTTPS traffic, such as a company network, the install step may fail
with a certificate error.)

## Publishing changes

From this `website` folder:

```bash
git add -A
git commit -m "Describe the change"
git push
```

GitHub rebuilds the site automatically; changes are live within a couple of minutes.

**Only this `website` folder is published.** Your original resume file sits one level up and is
not part of the site.

## Contact form

The form opens the visitor's own email app with a message to you already written (a `mailto:` link).
There's no server, no third-party form service, and nothing is stored. Visitors without an email app
set up get a "copy message" fallback and your address.
