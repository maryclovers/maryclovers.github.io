"""streamlit run app.py"""
from pathlib import Path

import altair as alt
import numpy as np
import pandas as pd
import streamlit as st

from forecast import by_hospital, countries, finish, forecast

HERE = Path(__file__).parent
INK, SOFT, SHORT = "#1d1d1f", "#86868b", "#e0a800"  # yellow only means behind

st.set_page_config(page_title="Is this trial going to finish on time?", layout="wide")


@st.cache_data
def load():
    return pd.read_csv(HERE / "data/enrolment.csv", parse_dates=["week"]), pd.read_csv(HERE / "data/register.csv")


enrolment, register = load()
last_week = enrolment["week"].max()
hospitals = by_hospital(enrolment)

st.title("Is this trial going to finish on time?")
st.write("The trial, the 14 hospitals and the weekly numbers are made up. The countries at the bottom come from the real public register.")

left, middle, right = st.columns(3)
target = left.number_input("Patients the trial needs", 150, 1000, 300, step=10)
deadline = pd.Timestamp(middle.date_input("Recruit them all by", pd.Timestamp("2027-06-30"), min_value=last_week))
extra = right.slider("Add new hospitals, open in 8 weeks", 0, 40, 0)

runs = forecast(enrolment, target, new_hospitals=extra)
best, middle_guess, worst = finish(runs, target, last_week)
weeks_left = max((deadline - last_week).days // 7, 0)
chance = (runs[:, min(weeks_left, runs.shape[1] - 1)] >= target).mean()
recruited = int(enrolment["patients"].sum())

a, b, c, d = st.columns(4)
a.metric("Recruited so far", f"{recruited} of {target}")
b.metric("Most likely to finish", f"{middle_guess:%d %b %Y}")
c.metric("Best and worst case", f"{best:%b %y} to {worst:%b %y}")
d.metric("Chance of making the date", "under 1%" if chance < 0.01 else f"{chance:.0%}")

# ---- the finish line ----
so_far = enrolment.groupby("week", as_index=False)["patients"].sum()
so_far["total"] = so_far["patients"].cumsum()
show = min(max((worst - last_week).days // 7, weeks_left) + 4, runs.shape[1] - 1)
low, mid, high = np.quantile(runs[:, :show + 1], [0.1, 0.5, 0.9], axis=0)
ahead = pd.DataFrame({"week": pd.date_range(last_week, periods=show + 1, freq="7D"), "low": low, "total": mid, "high": high})
ahead[["low", "total", "high"]] = ahead[["low", "total", "high"]].clip(upper=target)
x = alt.X("week:T", title=None, axis=alt.Axis(format="%b %Y", grid=False, tickCount=8))
y = alt.Y("total:Q", title="patients", scale=alt.Scale(domain=[0, target * 1.08]))
chart = (
    alt.Chart(ahead).mark_area(color=SOFT, opacity=0.35).encode(x=x, y=alt.Y("low:Q", title="patients"), y2="high:Q")
    + alt.Chart(ahead).mark_line(color=INK, strokeDash=[5, 4], strokeWidth=2).encode(x=x, y=y, tooltip=[alt.Tooltip("week:T", title="week of"), alt.Tooltip("low:Q", format=".0f", title="worst"), alt.Tooltip("total:Q", format=".0f", title="middle"), alt.Tooltip("high:Q", format=".0f", title="best")])
    + alt.Chart(so_far).mark_line(color=INK, strokeWidth=3).encode(x=x, y=y, tooltip=[alt.Tooltip("week:T", title="week of"), alt.Tooltip("total:Q", title="recruited")])
    + alt.Chart(pd.DataFrame({"y": [target]})).mark_rule(color=INK).encode(y="y:Q")
    + alt.Chart(pd.DataFrame({"x": [deadline]})).mark_rule(color=SHORT, strokeWidth=3).encode(x="x:T")
)
st.subheader("Where it is heading")
st.altair_chart(chart.properties(height=360), width="stretch")
st.caption("The solid line is what has happened. The dashed line is the middle guess, and the grey band is 8 runs in 10. The yellow line is the date it is supposed to finish.")

# ---- who is recruiting ----
st.subheader("Who is recruiting")
fair_share = target / len(hospitals) / ((deadline - enrolment["week"].min()).days / 30.4)
hospitals["pace"] = np.where(hospitals["a_month"] >= fair_share, "keeping up", "behind")
bars = alt.Chart(hospitals).mark_bar(height=16, cornerRadiusEnd=4).encode(
    y=alt.Y("hospital:N", sort="-x", title=None),
    x=alt.X("a_month:Q", title="patients a month", axis=alt.Axis(tickCount=5)),
    color=alt.Color("pace:N", title=None, scale=alt.Scale(domain=["keeping up", "behind"], range=[INK, SHORT]), legend=alt.Legend(orient="top")),
    tooltip=["hospital", "country", "patients", alt.Tooltip("weeks", title="weeks open"), alt.Tooltip("a_month", format=".2f", title="a month")])
line = alt.Chart(pd.DataFrame({"x": [fair_share]})).mark_rule(color=INK, strokeDash=[4, 3]).encode(x="x:Q")
st.altair_chart((bars + line).properties(height=26 * len(hospitals) + 60), width="stretch")
st.caption(f"The dashed line is {fair_share:.1f} a month, which is what every hospital would need to do to share the target equally.")

# ---- where to go next ----
st.subheader("Which countries to add")
places = countries(register, hospitals["country"].unique())
hide = st.multiselect("Leave these out", sorted(places.index), default=[c for c in ("Russia", "Ukraine") if c in places.index])
table = places.drop(index=hide).head(8).reset_index()[["country", "hospitals", "trials", "recruiting_now", "hospitals_per_trial"]]
table.columns = ["Country", "Hospitals that have done one", "Trials since 2015", "Trials recruiting now", "Hospitals for each trial recruiting now"]
st.dataframe(table, hide_index=True, width="stretch", column_config={"Trials recruiting now": st.column_config.NumberColumn(format="%d"), table.columns[4]: st.column_config.NumberColumn(format="%.0f")})
st.caption(f"Phase 3 Alzheimer's trials on ClinicalTrials.gov that started since 2015, downloaded {(HERE / 'data/downloaded.txt').read_text()}. "
           "The register does not say how many patients each country recruited, how long approval takes or what it costs. I left Russia and Ukraine out to start with because of the war, and the numbers cannot see that.")
