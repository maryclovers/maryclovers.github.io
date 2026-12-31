# maryclovers.github.io

My portfolio site. I build AI agents and test whether they read what they are given, and this is where that work lives.

Live at https://maryclovers.github.io

## How it is made

Plain HTML, one stylesheet and one JavaScript file. No framework and no build step.

- `index.html` is the home page
- `dissertation.html` is the full write-up of the chest CT report study
- `life-hq/` shows the dashboard I designed and built. Every picture on it comes from a demo copy with made-up data
- `trial-data-checks/` shows the clinical trial data checks, with one patient's weight you can change
- `projects/` lists the things I built for real jobs, each with what it got wrong
- `patient-diary/` is a copy, in this site's look, of the evening diary from [its own repository](https://github.com/maryclovers/patient-diary)
- `trial-recruitment/` is a copy of the [recruitment dashboard](https://github.com/maryclovers/trial-recruitment-dashboard). It is a Streamlit app that runs inside the browser, so there is no server behind it
- `waiting-list/` is the NHS waiting list dashboard for Hull
- `quality-tracker/`, `break-my-ai/`, `notes-to-records/` and `trial-entry/` are the pages you can try, copied from their own repositories. If one changes there, copy it here again
- `trial-report/` is a results section an AI wrote. Tap a number to see where it came from. It is made from `examples/` in the trial-report-writer repository
- `tell.js` runs the two small question tiles on the home page
- `cv/` is my CV as a web page, so it reads properly on a phone
- `style.css` holds the whole look, including the one rule that matters. Yellow only marks where a project fell short
- `site.js` draws every figure in code. The numbers sit next to the drawing that uses them, with the name of the repository they came from
- The scan on the home page can be dragged. It runs on a small spring in `site.js`, no library, and nothing glides on its own for anyone who asks their device for less motion
- `fonts/` holds Inter, under the SIL Open Font License. iPhones and Macs use their own system font, and everyone else gets Inter.
- `og.png` is the link preview image

The chest scan on the home page is invented. It is drawn from a few ellipses and curves, and no patient data is involved.

## The CV

`cv.pdf` is the public copy of my main CV. `cv/cv.json` holds its content, and `python3 cv/build_cv.py cv/cv.json cv.pdf` rebuilds it (needs python-docx and LibreOffice).

Then run `python3 cv/build_page.py`. It makes the web page from the same `cv.json`, so the two always say the same thing. If I ever swap the PDF and forget, the page notices and sends people to the PDF.

The public copy has no phone number and describes my Roche work by the kind of work only.

## Run it locally

```bash
python3 -m http.server
```

Then open http://localhost:8000
