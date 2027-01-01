import LandingFooter from '@/app/(marketing)/(home)/_components/landing/LandingFooter'
import LandingNav from '@/app/(marketing)/(home)/_components/landing/LandingNav'

export const metadata = {
  title: 'Terms of Service | Steam Game Idler',
  alternates: { canonical: '/tos' },
}

export default function TermsOfService() {
  return (
    <div className='landing min-h-screen bg-background'>
      <LandingNav />

      <div className='container mx-auto px-4 sm:px-6 md:px-8 max-w-3xl pt-36 pb-24'>
        <h1 className='page-enter gradient-text w-fit mx-auto text-4xl sm:text-5xl font-bold mb-10 text-center tracking-tight'>
          Terms of Service
        </h1>

        <div className='space-y-10'>
          <section>
            <p className='text-sm text-text-muted mb-6'>
              <span className='text-text-primary font-semibold'>Last Updated:</span> January 2, 2027
            </p>
            <p className='text-text-muted leading-relaxed'>
              These Terms of Service (&quot;Terms&quot;) govern your use of Steam Game Idler
              (&quot;SGI&quot;, &quot;the Application&quot;, &quot;we&quot;, &quot;us&quot;, or
              &quot;our&quot;), a desktop application designed to help you manage your Steam gaming
              activities. By downloading, installing, or using SGI, you agree to be bound by these
              Terms.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>1. Acceptance of Terms</h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              By accessing or using Steam Game Idler, you acknowledge that you have read,
              understood, and agree to be bound by these Terms of Service and our Privacy Policy. If
              you do not agree to these Terms, you must not use the Application.
            </p>
            <p className='text-text-muted leading-relaxed'>
              You must be at least 13 years old to use SGI. If you are under 18, you must have your
              parent or guardian&apos;s permission to use the Application.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              2. Description of Service
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              Steam Game Idler is a desktop application that provides the following functionality
              for your Steam account:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>
                <span className='text-text-primary font-medium'>Game Idling:</span> Simulate
                gameplay to increase playtime hours for games in your Steam library
              </li>
              <li>
                <span className='text-text-primary font-medium'>Trading Card Farming:</span>{' '}
                Automatically idle games to earn Steam trading cards and manage marketplace listings
              </li>
              <li>
                <span className='text-text-primary font-medium'>Achievement Management:</span>{' '}
                Unlock, lock, or toggle achievements for games you own
              </li>
              <li>
                <span className='text-text-primary font-medium'>Achievement Automation:</span>{' '}
                Automatically unlock achievements with human-like behavior patterns
              </li>
              <li>
                <span className='text-text-primary font-medium'>Auto-Idling:</span> Automatically
                start idling selected games when the application launches
              </li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              3. Steam Account Requirements
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>To use SGI, you must:</p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>Own a legitimate Steam account in good standing</li>
              <li>
                If using Local Sign-in, have the Steam client installed and running on your device —
                Steam Sign-in does not require this
              </li>
              <li>Own the games you wish to idle or manage achievements for</li>
              <li>
                Comply with all applicable{' '}
                <a
                  href='https://store.steampowered.com/subscriber_agreement/'
                  className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  Steam Subscriber Agreement
                </a>{' '}
                terms
              </li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              4. Acceptable Use Policy
            </h2>

            <h3 className='text-base font-medium text-text-primary mb-3'>4.1 Permitted Uses</h3>
            <p className='text-text-muted leading-relaxed mb-4'>You may use SGI to:</p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>Idle games you legitimately own to increase playtime or farm trading cards</li>
              <li>Manage achievements for games in your personal Steam library</li>
              <li>Automate repetitive tasks related to your own gaming activities</li>
              <li>Export and backup your application settings</li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3'>4.2 Prohibited Uses</h3>
            <p className='text-text-muted leading-relaxed mb-4'>You may NOT use SGI to:</p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>Access, modify, or manipulate Steam accounts that do not belong to you</li>
              <li>Circumvent Steam&apos;s security measures or anti-cheat systems</li>
              <li>Engage in any activity that violates Steam&apos;s Terms of Service</li>
              <li>
                Use the Application for commercial purposes or financial gain beyond legitimate
                trading card sales
              </li>
              <li>Share your Steam account credentials with others for use with SGI</li>
              <li>
                Attempt to reverse engineer, decompile, or modify the Application&apos;s core
                functionality
              </li>
              <li>
                Use SGI in a manner that could damage, disable, or impair Steam&apos;s services
              </li>
              <li>
                Engage in behavior that could be considered cheating in multiplayer or competitive
                games
              </li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              5. Third-Party Services and APIs
            </h2>

            <h3 className='text-base font-medium text-text-primary mb-3'>5.1 Steam Integration</h3>
            <p className='text-text-muted leading-relaxed mb-6'>
              SGI integrates with Steam&apos;s official APIs and services. Your use of these
              features is subject to Steam&apos;s Terms of Service and Privacy Policy. We are not
              responsible for any changes to Steam&apos;s APIs or services that may affect
              SGI&apos;s functionality.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>5.2 Steam Web API</h3>
            <p className='text-text-muted leading-relaxed'>
              Some features allow users to provide their own Steam Web API key. You are responsible
              for obtaining and managing your API key in accordance with{' '}
              <a
                href='https://steamcommunity.com/dev/apiterms'
                className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                target='_blank'
                rel='noopener noreferrer'
              >
                Steam&apos;s API Terms of Use
              </a>
              .
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3 mt-6'>5.3 Plugins</h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              SGI lets you install optional plugins. Most are made by independent developers, not by
              us. By installing a plugin, you understand that:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>
                You install and use plugins at your own risk. We review plugins before publishing
                them, but a review is not a guarantee that a plugin is safe, works correctly or
                follows Steam&apos;s terms
              </li>
              <li>
                You are responsible for the permissions you give a plugin and for what it does with
                your Steam account
              </li>
              <li>
                To the extent the law allows, we are not responsible for any loss caused by a plugin
                made by someone else, including lost items, money, data or account access
              </li>
              <li>
                A plugin&apos;s developer is responsible for supporting it, and may have terms and a
                privacy policy of their own
              </li>
              <li>
                We may refuse, remove or turn off any plugin at any time, including one you have
                already installed
              </li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3 mt-6'>5.4 Leaderboard</h3>
            <p className='text-text-muted leading-relaxed'>
              Joining the leaderboard is optional and shows your Steam name, picture and scores to
              other SGI users. It is for fun and has no prizes. Only submit scores that SGI
              recorded. We may reset scores, remove accounts, or change or close the leaderboard at
              any time.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3 mt-6'>
              5.5 SGI Cloud Beta
            </h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              SGI Cloud runs SGI for your Steam account on our server. It&apos;s an optional, free
              beta with a limited number of spots. By joining it, you understand that:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>
                You may only add a Steam account that is your own. Adding it gives our server access
                to that account, to do what you set up in SGI
              </li>
              <li>
                What it does counts as your own use of SGI, and everything in sections 7 and 8
                applies to it. Steam&apos;s rules don&apos;t allow idling, on your computer or on
                our server
              </li>
              <li>
                Your account is used from another country, which Steam can see. You can remove it
                from the Cloud at any time
              </li>
              <li>
                It&apos;s a test. It can be slow, stop working or lose data, and it isn&apos;t
                guaranteed to run all the time
              </li>
              <li>
                A spot is for a limited time, usually a week. Applying doesn&apos;t guarantee one,
                and a spot that isn&apos;t used in time may go to another person
              </li>
              <li>
                You may not share your spot, disturb the service, or use it for anything other than
                running SGI
              </li>
              <li>
                We may change, pause or end the beta, or remove an account from it, at any time. If
                SGI Cloud becomes a paid plan later, you won&apos;t be charged unless you subscribe
                to it yourself
              </li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              6. Steam Game Idler PRO Subscriptions
            </h2>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              6.1 PRO Subscription Overview
            </h3>
            <p className='text-text-muted leading-relaxed mb-6'>
              Steam Game Idler PRO is an optional subscription service that provides additional
              features and benefits while supporting the continued development of SGI. All core
              features of SGI remain free to use.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              6.2 Subscription Tiers and Pricing
            </h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              PRO is available in two subscription tiers, each offering a different set of benefits:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>
                <span className='text-text-primary font-medium'>Casual:</span> $2 USD per month —
                ad-free experience, exclusive themes, Discord role
              </li>
              <li>
                <span className='text-text-primary font-medium'>Gamer:</span> $4 USD per month —
                everything in Casual, plus automated Steam credentials, games list updates, free
                game redemption, and sell duplicate inventory items
              </li>
            </ul>
            <p className='text-text-muted leading-relaxed mb-6'>
              All prices are in USD and exclude applicable taxes. Prices are subject to change with
              reasonable notice to existing subscribers.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              6.3 Billing and Payment
            </h3>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>
                <span className='text-text-primary font-medium'>Payment Processing:</span> All
                payments are processed securely through one of our third-party payment processors,
                Stripe or PayPal, depending on which option you choose at checkout
              </li>
              <li>
                <span className='text-text-primary font-medium'>Recurring Billing:</span> PRO
                subscriptions are billed on a monthly recurring basis unless canceled
              </li>
              <li>
                <span className='text-text-primary font-medium'>Auto-Renewal:</span> Your
                subscription will automatically renew each month unless you cancel before the
                renewal date
              </li>
              <li>
                <span className='text-text-primary font-medium'>Payment Methods:</span> We accept
                payment methods supported by Stripe and PayPal (credit cards, debit cards, PayPal
                balance, and other methods as available)
              </li>
              <li>
                <span className='text-text-primary font-medium'>Failed Payments:</span> If a payment
                fails, we will attempt to process it again. Continued payment failures may result in
                suspension of PRO benefits
              </li>
              <li>
                <span className='text-text-primary font-medium'>Receipts:</span> You will receive
                email receipts for all successful payments
              </li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              6.4 Subscription Data Collection
            </h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              When you subscribe to PRO, we collect and store:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>Your Steam ID</li>
              <li>Your email address</li>
              <li>Your Discord User ID (only if you claim the donator role)</li>
              <li>Subscription status and tier information</li>
            </ul>
            <p className='text-text-muted leading-relaxed mb-6'>
              We do NOT store your payment information. All payment details are securely handled by
              Stripe or PayPal, depending on which payment method you choose. See our Privacy Policy
              for more information.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>6.5 Cancellation</h3>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>
                You may cancel your PRO subscription at any time through the application settings
              </li>
              <li>
                After cancellation, you will retain access to PRO benefits until the end of your
                current billing period
              </li>
              <li>No refunds will be issued for partial billing periods after cancellation</li>
              <li>You can resubscribe at any time after canceling</li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3'>6.6 Switching Tiers</h3>
            <p className='text-text-muted leading-relaxed mb-6'>
              To switch between PRO tiers, you must cancel your current subscription and subscribe
              to your desired tier. Changes will take effect at the start of the next billing
              period.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>6.7 Refund Policy</h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              PRO subscriptions are considered donations to support SGI development and are
              generally non-refundable. However, refunds may be considered on a case-by-case basis
              for:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>Billing errors or duplicate charges</li>
              <li>Technical issues preventing access to PRO features</li>
              <li>Other exceptional circumstances</li>
            </ul>
            <p className='text-text-muted leading-relaxed mb-6'>
              To request a refund, contact us through our Discord server or email
              contact@steamgameidler.com within 14 days of the charge.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>6.8 Chargebacks</h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              <span className='text-text-primary font-medium'>Important:</span> If you dispute a
              charge with your bank or credit card company (chargeback) without first contacting us,
              your access to Steam Game Idler and all of its features may be permanently revoked.
              Fraudulent chargebacks cause significant harm to our small independent project.
            </p>
            <p className='text-text-muted leading-relaxed mb-6'>
              If you believe a charge was made in error, please contact us first at
              contact@steamgameidler.com or through our Discord server so we can resolve the issue.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              6.9 Modification of PRO Features
            </h3>
            <p className='text-text-muted leading-relaxed mb-6'>
              We reserve the right to add, modify, or remove PRO features at any time. We will make
              reasonable efforts to notify subscribers of significant changes. If changes
              substantially diminish the value of your subscription, you may cancel and request a
              prorated refund for the remaining period.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              6.10 Termination of PRO Access
            </h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              We may suspend or terminate your PRO subscription if:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>You violate these Terms of Service</li>
              <li>You engage in fraudulent chargebacks</li>
              <li>You abuse PRO features or attempt to share access with others</li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              6.11 License Keys and Device Transfers
            </h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              Some PRO subscriptions, particularly legacy subscriptions, are identified by their
              Steam ID rather than a license key. A license key is active on only one device at a
              time.
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>
                You may transfer your license key to a new device at any time through Settings →
                Subscription
              </li>
              <li>Transferring a license key deactivates PRO access on the previous device</li>
              <li>
                Reinstalling the application on the same device does not require a transfer, as the
                device is recognized by its hardware identifier
              </li>
              <li>
                Attempting to circumvent the one-device-at-a-time restriction may result in
                suspension of your PRO subscription
              </li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              7. Account Security and Responsibility
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>You are solely responsible for:</p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>Maintaining the security of your Steam account credentials</li>
              <li>All activities that occur under your Steam account while using SGI</li>
              <li>Ensuring your Steam account remains in good standing</li>
              <li>Complying with Steam&apos;s security requirements and policies</li>
              <li>Any consequences resulting from your use of SGI with your Steam account</li>
            </ul>
            <p className='text-text-muted leading-relaxed'>
              We strongly recommend enabling Steam Guard and following Steam&apos;s security best
              practices.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              8. Risks and Disclaimers
            </h2>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              8.1 Steam Account Risks
            </h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              <span className='text-text-primary font-medium'>USE AT YOUR OWN RISK:</span> While SGI
              is designed to work within Steam&apos;s guidelines, the use of any third-party
              automation tool carries inherent risks, including but not limited to:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>Potential Steam account restrictions or bans</li>
              <li>Loss of trading privileges</li>
              <li>Achievement or game progress issues</li>
              <li>Temporary or permanent limitations on Steam features</li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3'>8.2 No Guarantees</h3>
            <p className='text-text-muted leading-relaxed mb-4'>We do not guarantee that:</p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>SGI will always be compatible with Steam&apos;s current or future systems</li>
              <li>Your Steam account will remain unaffected by using SGI</li>
              <li>All features will work as expected in all circumstances</li>
              <li>Trading card drops or achievement unlocks will occur as anticipated</li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              9. Intellectual Property
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              SGI is a public source code software released under the{' '}
              <a
                href='https://github.com/zevnda/steam-game-idler/blob/main/LICENSE'
                className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                target='_blank'
                rel='noopener noreferrer'
              >
                Elastic License 2.0
              </a>
              . You may freely view, modify, and distribute the software, including for your own
              personal use, in accordance with that license.
            </p>
            <p className='text-text-muted leading-relaxed mb-4'>
              However, the license does not permit you to move, change, disable, or circumvent the
              license key functionality that gates PRO features (see section 6.11), or to remove or
              obscure any functionality protected by it. Distributing a modified copy of SGI that
              bypasses PRO licensing checks is a violation of both the license and these Terms.
            </p>
            <p className='text-text-muted leading-relaxed'>
              Steam, the Steam logo, and related marks are trademarks of Valve Corporation. We are
              not affiliated with or endorsed by Valve Corporation.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              10. Limitation of Liability
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              TO THE MAXIMUM EXTENT PERMITTED BY LAW, WE SHALL NOT BE LIABLE FOR ANY INDIRECT,
              INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING BUT NOT LIMITED TO:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>Loss of Steam account access or restrictions</li>
              <li>Loss of game progress, achievements, or trading cards</li>
              <li>Financial losses related to Steam marketplace activities</li>
              <li>Data loss or corruption</li>
              <li>Any damages arising from your use of SGI</li>
            </ul>
            <p className='text-text-muted leading-relaxed'>
              Our total liability shall not exceed the amount you paid for SGI (which is $0, as SGI
              is free software).
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>11. Indemnification</h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              You agree to indemnify and hold harmless SGI, its developers, and contributors from
              any claims, damages, or expenses arising from:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>Your use of SGI</li>
              <li>Your violation of these Terms</li>
              <li>Your violation of Steam&apos;s Terms of Service</li>
              <li>Any actions taken with your Steam account while using SGI</li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>12. Termination</h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              You may stop using SGI at any time by uninstalling the Application. These Terms remain
              in effect until terminated.
            </p>
            <p className='text-text-muted leading-relaxed'>
              We may discontinue SGI or modify its features at any time without notice. We reserve
              the right to refuse service to anyone for any reason at any time.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              13. Updates and Modifications
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              We may update SGI from time to time to add features, fix bugs, or improve
              compatibility. You are encouraged to keep SGI updated to the latest version.
            </p>
            <p className='text-text-muted leading-relaxed mb-4'>
              We reserve the right to modify these Terms at any time. Material changes will be
              communicated through:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>Updates to this page with a revised &quot;Last Updated&quot; date</li>
              <li>Application notifications</li>
              <li>Announcements in our GitHub repository</li>
            </ul>
            <p className='text-text-muted leading-relaxed'>
              Your continued use of SGI after any modifications constitutes acceptance of the
              updated Terms.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              14. Source Available and Community
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              SGI is developed as a public source code project. You can contribute to its
              development, report issues, or suggest improvements through our{' '}
              <a
                href='https://github.com/zevnda/steam-game-idler'
                className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                target='_blank'
                rel='noopener noreferrer'
              >
                GitHub repository
              </a>
              .
            </p>
            <p className='text-text-muted leading-relaxed'>
              Community contributions are welcome and appreciated, but all contributors must agree
              to follow our code of conduct and contribution guidelines.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              15. Governing Law and Dispute Resolution
            </h2>
            <p className='text-text-muted leading-relaxed'>
              These Terms shall be governed by and construed in accordance with the laws of
              Australia, without regard to its conflict of law principles. Any disputes arising from
              these Terms or your use of SGI should first be addressed by contacting us at
              contact@steamgameidler.com.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              16. Contact Information
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              If you have questions about these Terms of Service, please contact us through:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>
                <span className='text-text-primary font-medium'>Email:</span>{' '}
                contact@steamgameidler.com (for billing and subscription inquiries)
              </li>
              <li>
                <span className='text-text-primary font-medium'>Discord:</span>{' '}
                <a
                  href='https://discord.com/invite/5kY2ZbVnZ8'
                  className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  Open a support ticket
                </a>
              </li>
              <li>
                <span className='text-text-primary font-medium'>GitHub Issues:</span>{' '}
                <a
                  href='https://github.com/zevnda/steam-game-idler/issues'
                  className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  Report issues or ask questions
                </a>
              </li>
              <li>
                <span className='text-text-primary font-medium'>GitHub Discussions:</span>{' '}
                <a
                  href='https://github.com/zevnda/steam-game-idler/discussions'
                  className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  Community discussions and support
                </a>
              </li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>17. Severability</h2>
            <p className='text-text-muted leading-relaxed'>
              If any provision of these Terms is found to be invalid or unenforceable, the remaining
              provisions shall remain in full force and effect.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>18. Entire Agreement</h2>
            <p className='text-text-muted leading-relaxed'>
              These Terms of Service, together with our Privacy Policy, constitute the entire
              agreement between you and SGI regarding the use of the Application.
            </p>
          </section>

          <section className='pt-6' style={{ borderTop: '1px solid var(--color-border)' }}>
            <p className='text-xs text-text-muted text-center'>
              By using Steam Game Idler, you acknowledge that you have read and understood these
              Terms of Service and agree to be bound by them.
            </p>
          </section>
        </div>
      </div>

      <LandingFooter />
    </div>
  )
}
