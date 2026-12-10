import { Link } from '@tanstack/react-router'
import { CalendarDays, Hourglass } from 'lucide-react'

import content from '@/content.json'
import photo from '@/assets/yourator-demo.jpg?responsive'
import { ResponsiveImage } from '@/components/responsive-image'
import { buttonVariants } from '@/components/ui/button'
import { useCountdown } from '@/lib/countdown'
import { deadlines } from '@/lib/deadlines'
import { formatDateTime } from '@/lib/schedule'

const text = content.session_page.yourator

/**
 * SITCON × Yourator Demo 展, promoted on the Demo 展 page under 重要時程
 * while it takes entries. A photo and a green card read as one shape
 * (outer corners `xl`, inner `sm`): side by side from `md`, the photo on
 * top below it. The photo only sets the scene; everything to read is in
 * the card, top to bottom: the pitch, then one block with when it is and
 * when to sign up by (with the days left), then the buttons. Its 報名截止
 * is the Demo 展 schedule's `yourator` row, the same date that closes the
 * form's section; the banner waits for that date and goes away once it
 * passes.
 */
export function YouratorBanner() {
  const deadline = deadlines.yourator
  const countdown = useCountdown(deadline)
  if (deadline === null || countdown === null || countdown.expired) {
    return null
  }

  return (
    <section aria-labelledby="yourator" className="px-2.5 pb-15">
      <div className="mx-auto flex max-w-content flex-col gap-2.5 px-2.5 md:flex-row">
        <div className="relative aspect-4/3 md:aspect-auto md:w-1/2 md:shrink-0">
          <ResponsiveImage
            image={photo}
            alt={text.imageAlt}
            sizes="(min-width: 48rem) 30rem, 100vw"
            className="absolute inset-0 size-full rounded-t-xl rounded-b-sm object-cover md:rounded-l-xl md:rounded-r-sm"
          />
        </div>
        <div className="flex flex-1 flex-col gap-7.5 rounded-t-sm rounded-b-xl bg-green px-7.5 py-10 text-background md:rounded-l-sm md:rounded-r-xl md:px-10">
          <div className="flex flex-col gap-2.5">
            <p className="text-body font-bold">{text.kicker}</p>
            <h2
              id="yourator"
              className="text-h1 font-extrabold text-balance break-keep"
            >
              {text.title}
            </h2>
            <p className="text-paragraph">{text.description}</p>
          </div>
          <dl className="flex flex-col gap-5 rounded-sm bg-background p-5 text-foreground">
            <div className="flex flex-col gap-1.25">
              <dt className="flex items-center gap-2.5 text-body font-bold">
                <CalendarDays aria-hidden className="size-6 shrink-0" />
                {text.show}
              </dt>
              <dd className="text-paragraph">
                {text.date}
                <br />
                {text.venue}
              </dd>
            </div>
            <div className="flex flex-col gap-1.25">
              <dt className="flex items-center gap-2.5 text-body font-bold">
                <Hourglass aria-hidden className="size-6 shrink-0" />
                {text.deadline}
              </dt>
              <dd className="flex flex-wrap items-center gap-x-2.5 gap-y-1.25 text-paragraph">
                {formatDateTime(deadline)}
                <span className="rounded-full bg-yellow px-2.5 text-body font-extrabold text-black">
                  {countdown.days > 0
                    ? text.countdown.replace('{days}', String(countdown.days))
                    : text.countdownToday}
                </span>
              </dd>
            </div>
          </dl>
          <div className="flex flex-wrap justify-end gap-2.5">
            <a
              href={text.learnMoreHref}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: 'outline' })}
            >
              {text.learnMore}
            </a>
            <Link
              to="/submit/$type"
              params={{ type: 'demo' }}
              className={buttonVariants({ variant: 'dark' })}
            >
              {text.submit}
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
