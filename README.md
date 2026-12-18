# William Yu — personal website

A small Jekyll site, ready for free hosting on GitHub Pages. Nothing here is published yet.

## What's where

| To change… | Edit |
| --- | --- |
| Name, email, LinkedIn, site description | `_config.yml` |
| Home page | `index.html` |
| About page | `about.md` |
| Project cards | `_data/projects.yml` (`featured: true` puts one on the home page) |
| Blog posts | `_posts/` |
| Contact page | `contact.html` (form logic: `assets/js/contact.js`) |
| Colors and fonts | the variables at the top of `assets/css/style.css` |
| Headshot | replace `assets/img/headshot.jpg` |

## Writing a blog post

1. Make a new file in `_posts/` named `YYYY-MM-DD-short-title.md`, for example
   `_posts/2027-01-15-what-i-learned-rolling-out-zero-trust.md`.
   The date in the name is the post's date.
2. Start it with this header, then write in Markdown underneath:

   ```markdown
   ---
   title: "What I learned rolling out Zero Trust"
   description: "One sentence that shows up in the blog list."
   tags: [security, zero-trust]
   ---

   Your post starts here. Use **bold**, *italics*, [links](https://example.com),
   ## headings, - bullet lists, and > quotes.
   ```

3. Images: put them in `assets/img/` and use
   `![Description of the image]({{ '/assets/img/your-image.png' | relative_url }})`.

That's it. The blog page, home page, RSS feed, and older/newer links update on their own.
Posts dated in the future don't appear until that date. To keep a draft private, put it in a
`_drafts/` folder (no date in the file name); drafts are never published.

## Previewing on your Mac

The Ruby that comes with macOS is too old, so the easiest way is Docker (already installed):

```bash
docker run --rm -it -p 4000:4000 -v "$PWD":/site -w /site ruby:3.3 bash -c "bundle install && bundle exec jekyll serve --host 0.0.0.0 --livereload"
```

Then open http://localhost:4000. Run it from this `website` folder. Press Ctrl+C to stop.

## Putting it online for free (GitHub Pages), when you're ready

1. Create a free GitHub account if you don't have one.
2. Create a **public** repository named `<your-username>.github.io`.
3. In `_config.yml`, set `url: "https://<your-username>.github.io"` (leave `baseurl` empty).
4. Upload the contents of this `website` folder to that repository (GitHub Desktop is the easiest
   way: add this folder as a repository, then publish it).
5. In the repository, go to **Settings → Pages** and set the source to the `main` branch, root folder.

After a minute or two the site is live at `https://<your-username>.github.io`. Every time you add a
post and push it, GitHub rebuilds the site automatically. A custom domain (like williamyu.com) can be
added later under Settings → Pages; the domain costs money, the hosting stays free.

**Only this `website` folder should be uploaded.** Your resume file sits one level up and is not part
of the site, which keeps your phone number off the web.

## Contact form

The form opens the visitor's own email app with a message to you already written (a `mailto:` link).
There's no server, no third-party form service, and nothing is stored. Visitors without an email app
set up get a "copy message" fallback and your address.
