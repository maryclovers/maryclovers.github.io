"""when will the trial finish? this works it out thousands of times and looks at the spread.

a hospital that has recruited 2 people in 10 weeks might be slow, or it might have had a bad 10 weeks. so i never
trust one hospital's average on its own. each one gets pulled towards what hospitals in this trial are usually like,
and the fewer weeks it has been open, the harder it gets pulled. that is a gamma prior on a poisson rate.
"""
import numpy as np
import pandas as pd


def by_hospital(enrolment):
    table = enrolment.groupby(["hospital", "country"], as_index=False).agg(patients=("patients", "sum"), weeks=("week", "nunique"))
    table["a_month"] = table["patients"] / table["weeks"] * 52 / 12
    return table


def usual_speed(patients, weeks):
    """the prior, worked out from all the hospitals together. shape says how alike they are, scale sets the average."""
    rate = patients.sum() / weeks.sum()
    # the spread i see is real differences plus plain luck, so take the luck off
    spread = np.average((patients / weeks - rate) ** 2, weights=weeks) - rate * len(weeks) / weeks.sum()
    spread = max(spread, (0.2 * rate) ** 2)
    return rate ** 2 / spread, rate / spread


def forecast(enrolment, target, new_hospitals=0, new_from=8, most_weeks=520, runs=4000, seed=1):
    """returns how many patients there are each week in every run, starting from now."""
    rng = np.random.default_rng(seed)
    table = by_hospital(enrolment)
    patients, weeks = table["patients"].to_numpy(float), table["weeks"].to_numpy(float)
    shape, per = usual_speed(patients, weeks)
    speeds = rng.gamma(shape + patients, 1 / (per + weeks), size=(runs, len(table)))
    total = np.zeros((runs, most_weeks + 1))
    total[:, 0] = patients.sum()
    weekly = np.repeat(speeds.sum(axis=1)[:, None], most_weeks, axis=1)
    if new_hospitals:  # i know nothing about these yet, so they get the usual speed and all its uncertainty
        weekly[:, new_from:] += rng.gamma(shape, 1 / per, size=(runs, new_hospitals)).sum(axis=1)[:, None]
    total[:, 1:] = patients.sum() + rng.poisson(weekly).cumsum(axis=1)
    return total


def finish(total, target, last_week):
    """best case, middle and worst case. 8 runs in 10 land between the best and the worst."""
    reached = total >= target
    weeks = np.where(reached.any(axis=1), reached.argmax(axis=1), total.shape[1])
    return [pd.Timestamp(last_week) + pd.Timedelta(weeks=int(w)) for w in np.quantile(weeks, [0.1, 0.5, 0.9])]


def countries(register, already, fewest=20):
    """which country has hospitals that know how to do this, without everybody else queuing for them?"""
    named = register[~register["hospital"].str.contains("research site|investigative site|investigational site", case=False, na=True)]
    table = named.groupby("country").agg(hospitals=("hospital", "nunique"), trials=("trial", "nunique"))
    table["recruiting_now"] = register[register["status"] == "RECRUITING"].groupby("country")["trial"].nunique()
    table = table.fillna(0).query("hospitals >= @fewest").drop(index=[c for c in already if c in table.index])
    table["hospitals_per_trial"] = table["hospitals"] / table["recruiting_now"].clip(lower=1)
    return table.sort_values("hospitals_per_trial", ascending=False)
