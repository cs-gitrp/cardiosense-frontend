import { int } from "@/lib/cardiosense/hood/format";
import { Numbers } from "./HeartAge";
import { heartAgeData as D, pct, years } from "./age-data";

/** Heart age on the evidence page: what was promised, what held, and where it falls short. */
export function HeartAgeEvidence() {
  const sites = Object.values(D.external).map((s) => s.overall.coverage);
  const old = D.test.byAge["75+"];
  return (
    <section id="heart-age" aria-labelledby="heart-age-h" className="ev-sec scroll-mt-24">
      <div className="ev-head">
        <h2 id="heart-age-h" className="display-m">Heart age held its promise at home, less so away</h2>
        <p className="lede">
          It gives a range meant to hold the person&apos;s real age 9 times in 10. On {int(D.test.overall.n)} ECGs it had never seen, it
          did: {pct(D.test.overall.coverage)}. It learned from {int(D.trainedOn)} ECGs recorded in Brazilian primary care.
        </p>
      </div>
      <div className="ev-abroad">
        <Numbers />
        <div className="ev-aside">
          <p className="cal">
            It is weaker elsewhere. At hospitals in Germany, the USA and China the range held {pct(Math.min(...sites))} to {pct(Math.max(...sites))} of
            the time. For people of 75 and over it held {pct(old.coverage)} of the time even in Brazil, and read about {Math.round(-old.gap.median)} years too young.
          </p>
          <p>The range is also wide: {Math.round(D.test.overall.width)} years on average, because hearts of the same age differ a lot.</p>
          <p>
            The same person recorded twice within a week read {years(D.repeat.median_change_years)} years apart (median
            of {D.repeat.people} hospital patients). We did not test whether heart age predicts anything about a person&apos;s health.
          </p>
        </div>
      </div>
    </section>
  );
}
