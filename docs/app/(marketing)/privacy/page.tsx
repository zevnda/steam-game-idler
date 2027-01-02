import LandingFooter from '@/app/(marketing)/(home)/_components/landing/LandingFooter'
import LandingNav from '@/app/(marketing)/(home)/_components/landing/LandingNav'

export const metadata = {
  title: 'Privacy Policy | Steam Game Idler',
  alternates: { canonical: '/privacy' },
}

export default function PrivacyPolicy() {
  return (
    <div className='landing min-h-screen bg-background'>
      <LandingNav />

      <div className='container mx-auto px-4 sm:px-6 md:px-8 max-w-3xl pt-36 pb-24'>
        <h1 className='page-enter gradient-text w-fit mx-auto text-4xl sm:text-5xl font-bold mb-10 text-center tracking-tight'>
          Privacy Policy
        </h1>

        <div className='space-y-10'>
          <section>
            <p className='text-sm text-text-muted mb-6'>
              <span className='text-text-primary font-semibold'>Last Updated:</span> January 2, 2027
            </p>
            <p className='text-text-muted leading-relaxed'>
              Steam Game Idler (&quot;SGI&quot;, &quot;the Application&quot;, &quot;we&quot;,
              &quot;us&quot;, or &quot;our&quot;) respects your privacy and is committed to
              protecting your personal information. This Privacy Policy explains how we collect,
              use, and safeguard your information when you use our desktop application or visit our
              website.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              1. Information We Collect
            </h2>
            <p className='text-text-muted leading-relaxed mb-6'>
              Most of the following information is processed and stored locally on your device.
              However, some information may be transmitted to Steam&apos;s servers when interacting
              with the Steam Web API, or to our servers when using PRO subscription features or
              joining the leaderboard or the SGI Cloud beta. This data transmission is limited to
              facilitating the app&apos;s functionality.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              1.1 Steam Account Information
            </h3>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>
                <span className='text-text-primary font-medium'>Steam ID:</span> Your unique Steam
                identifier to manage your game library and settings
              </li>
              <li>
                <span className='text-text-primary font-medium'>Steam Username:</span> Your Steam
                persona name for display purposes
              </li>
              <li>
                <span className='text-text-primary font-medium'>Game Library Data:</span>{' '}
                Information about games in your Steam library, including achievements and trading
                card data
              </li>
              <li>
                <span className='text-text-primary font-medium'>Steam Web API Key:</span> If
                provided, used to access enhanced Steam features (optional)
              </li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              1.2 Authentication Data
            </h3>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>
                <span className='text-text-primary font-medium'>Steam Session Cookies:</span>{' '}
                Including sessionid, steamLoginSecure, and steamMachineAuth tokens for card farming
                features
              </li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              1.3 Application Settings
            </h3>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>
                <span className='text-text-primary font-medium'>User Preferences:</span> Your
                application settings including achievement unlocker configurations, card farming
                preferences, and general settings
              </li>
              <li>
                <span className='text-text-primary font-medium'>Game-Specific Settings:</span>{' '}
                Custom configurations for individual games (idle time limits, achievement unlock
                limits, etc.)
              </li>
              <li>
                <span className='text-text-primary font-medium'>Application State:</span>{' '}
                Information about your current session and application usage
              </li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              1.4 PRO Subscription Data (Optional)
            </h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              If you subscribe to Steam Game Idler PRO, we collect and store the following
              information in our secure database to manage your subscription:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>
                <span className='text-text-primary font-medium'>Steam ID:</span> To link your PRO
                subscription to your Steam account and verify subscription status
              </li>
              <li>
                <span className='text-text-primary font-medium'>Email Address:</span> Required for
                billing communications, receipts, and subscription management notifications
              </li>
              <li>
                <span className='text-text-primary font-medium'>Discord User ID:</span> Optional,
                only stored if you manually claim the Discord donator role through our Discord
                server
              </li>
              <li>
                <span className='text-text-primary font-medium'>
                  Payment Processor Reference ID:
                </span>{' '}
                A Stripe Customer ID or PayPal Payer ID, depending on which payment method you
                choose, linking your subscription to our payment processor (we do not store any
                credit card, PayPal, or banking details)
              </li>
              <li>
                <span className='text-text-primary font-medium'>Subscription Status:</span>{' '}
                Information about your active subscription tier, renewal date, and status
              </li>
            </ul>
            <p className='text-text-muted leading-relaxed'>
              <span className='text-text-primary font-medium'>Important:</span> We do NOT store any
              credit card numbers, banking information, or payment details. All payment information
              is securely handled and stored by Stripe or PayPal, our payment processors.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3 mt-6'>
              1.5 Device Identification
            </h3>
            <p className='text-text-muted leading-relaxed'>
              To verify and protect PRO subscriptions from unauthorized sharing across devices, SGI
              generates a device fingerprint (a non-personal hardware identifier) and sends it to
              our subscription verification service together with your Steam ID or license key. Some
              PRO subscribers, particularly legacy subscribers, are identified by their Steam ID
              rather than a license key. A license key is active on one device at a time and can be
              transferred to a new device through the application&apos;s settings.
            </p>
            <p className='text-text-muted leading-relaxed mt-4'>
              We also use it to count how many devices use SGI each day and month, so we can see how
              the app is growing. It&apos;s scrambled before it&apos;s saved so it can&apos;t be
              traced back to you, and these records are cleared after about 40 days. After that,
              only the overall totals remain.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3 mt-6'>
              1.6 Leaderboard (Optional)
            </h3>
            <p className='text-text-muted leading-relaxed'>
              If you join the leaderboard, we store your Steam ID, Steam name and picture, and how
              much SGI did for that account each day, such as hours idled and cards farmed. Your
              name, picture, scores and PRO tier are shown publicly to other SGI users. Steam
              confirms the account is yours; we never receive your password. We may compare scores
              with your public Steam profile to detect cheating. Totals without names may be shown
              on our website.
            </p>
            <p className='text-text-muted leading-relaxed mt-4'>
              If you have PRO, your license key and device fingerprint are sent along to check your
              tier. The leaderboard doesn&apos;t store them. If you don&apos;t join, none of this is
              sent.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3 mt-6'>
              1.7 SGI Cloud Beta (Optional)
            </h3>
            <p className='text-text-muted leading-relaxed'>
              SGI Cloud runs SGI on our server, so your own computer can be off. It&apos;s optional,
              and nothing below is sent unless you ask to join the beta. When you do, we store:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mt-4'>
              <li>
                Your Steam ID and your answers to the questions. Steam confirms the account is yours
              </li>
              <li>Your email address, if you enter one</li>
              <li>
                Your SGI version, operating system and PRO tier, the name of your computer, and a
                one-way hash of its device identifier, to accept one application per computer
              </li>
            </ul>
            <p className='text-text-muted leading-relaxed mt-4'>
              If you get in and add your Steam account, we also store:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mt-4'>
              <li>
                <span className='text-text-primary font-medium'>A Steam sign-in:</span> A separate
                sign-in for SGI Cloud with its own access to your account, stored encrypted. We
                never receive your password or Steam Guard codes
              </li>
              <li>
                <span className='text-text-primary font-medium'>
                  Your account name, games and settings:
                </span>{' '}
                Your Steam account name, game library, and the lists and settings SGI needs to run
              </li>
              <li>
                <span className='text-text-primary font-medium'>What it did:</span> Such as hours
                idled, cards farmed and how long it was online, so SGI can show it to you
              </li>
              <li>
                <span className='text-text-primary font-medium'>How much it uses:</span> Its memory,
                processor and internet use over the last week, so we can see when the server gets
                busy
              </li>
              <li>
                <span className='text-text-primary font-medium'>Connected phones:</span> The type of
                each phone or browser you connect, and when it was last used
              </li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              2. How We Use Your Information
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              We use the collected information solely to provide SGI&apos;s functionality:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>
                <span className='text-text-primary font-medium'>Game Management:</span> To idle
                games, unlock achievements, and manage trading cards in your Steam library
              </li>
              <li>
                <span className='text-text-primary font-medium'>Session Management:</span> To
                maintain your login state and validate Steam sessions for card farming
              </li>
              <li>
                <span className='text-text-primary font-medium'>Settings Persistence:</span> To save
                and restore your application preferences between sessions
              </li>
              <li>
                <span className='text-text-primary font-medium'>Steam API Integration:</span> To
                retrieve game information, achievement data, and trading card details
              </li>
              <li>
                <span className='text-text-primary font-medium'>PRO Subscription Management:</span>{' '}
                To verify your subscription status, provide PRO features, send billing
                notifications, and manage your subscription lifecycle
              </li>
              <li>
                <span className='text-text-primary font-medium'>Communication:</span> To send you
                important updates about your subscription, billing receipts, and service
                announcements (PRO subscribers only)
              </li>
            </ul>
            <p className='text-text-muted leading-relaxed'>
              We will never sell your personal information or use it for purposes unrelated to
              providing and improving Steam Game Idler.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              3. Data Storage and Security
            </h2>

            <h3 className='text-base font-medium text-text-primary mb-3'>3.1 Local Storage</h3>
            <p className='text-text-muted leading-relaxed mb-6'>
              Most of your data is stored locally on your device in the application&apos;s data
              directory. We do not transmit your personal information to external servers except
              when necessary to communicate with Steam&apos;s official APIs, to manage your PRO
              subscription (if applicable), to show you on the leaderboard if you join it, or to run
              SGI Cloud if you use it.
            </p>
            <p className='text-text-muted leading-relaxed mb-6'>
              This includes a history of what SGI did for each of your accounts, such as hours
              idled, cards farmed and achievements unlocked. It stays on your device, except for the
              daily totals of an account that joined the leaderboard (see section 1.6) and what SGI
              Cloud did for you (see section 1.7). Deleting the application data when you uninstall
              SGI removes all of it from your device.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>3.2 Remote Storage</h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              If you subscribe to Steam Game Idler PRO, the following information is stored in our
              secure database:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>Steam ID</li>
              <li>Email address</li>
              <li>Discord User ID (if claimed)</li>
              <li>Stripe Customer ID or PayPal Payer ID (reference only)</li>
              <li>Subscription status and tier information</li>
            </ul>
            <p className='text-text-muted leading-relaxed mb-6'>
              To keep your subscription status up to date, the application periodically (roughly
              every 3 hours) re-checks your subscription with this service, sending your device
              fingerprint along with your Steam ID or license key. See section 4.5 for more detail.
            </p>
            <p className='text-text-muted leading-relaxed mb-6'>
              If you join the leaderboard, what&apos;s described in section 1.6 is stored in a
              separate database, hosted by Cloudflare.
            </p>
            <p className='text-text-muted leading-relaxed mb-6'>
              If you join the SGI Cloud beta, what&apos;s described in section 1.7 is stored on our
              server in Finland, rented from Hetzner. Each user&apos;s Cloud runs separately from
              everyone else&apos;s. No server is completely safe. If we ever learn that somebody got
              into it, we stop it and tell the people affected as soon as we can.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>3.3 Data Retention</h3>
            <p className='text-text-muted leading-relaxed mb-6'>
              <span className='text-text-primary font-medium'>PRO Subscription Data:</span> We
              retain your subscription information for as long as your subscription is active, plus
              an additional period after cancellation as required for billing records, dispute
              resolution, and legal compliance (typically 7 years). You may request deletion of your
              data by contacting us, subject to our legal obligations.
            </p>
            <p className='text-text-muted leading-relaxed mb-6'>
              <span className='text-text-primary font-medium'>Usage Counts:</span> Scrambled device
              records used for daily and monthly counts are cleared after about 40 days. The overall
              totals are kept indefinitely and contain no information about individual users.
            </p>
            <p className='text-text-muted leading-relaxed mb-6'>
              <span className='text-text-primary font-medium'>Leaderboard:</span> Kept for as long
              as you&apos;re on it. Leaving deletes it from our database straight away, and backups
              are gone within 30 days. If we remove an account for cheating, we keep its Steam ID to
              stop it rejoining.
            </p>
            <p className='text-text-muted leading-relaxed mb-6'>
              <span className='text-text-primary font-medium'>SGI Cloud Beta:</span> Removing your
              account from the Cloud deletes its Steam sign-in and everything it kept to run,
              straight away. The same happens when your time in the beta ends. Your email address is
              deleted within about a month after that, and all addresses are deleted when the beta
              ends. We keep your Steam ID and account name, the rest of your application and your
              list of connected devices while we work on SGI Cloud, or until you ask us to delete
              them.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              3.4 Local Data Location
            </h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              Your local application data is stored in the following location on your device:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>
                <span className='text-text-primary font-medium'>Windows:</span>{' '}
                %AppData%\Roaming\com.zevnda.steam-game-idler
              </li>
              <li>
                <span className='text-text-primary font-medium'>Linux:</span>{' '}
                ~/.local/share/com.zevnda.steam-game-idler
              </li>
              <li>
                <span className='text-text-primary font-medium'>macOS:</span> ~/Library/Application
                Support/com.zevnda.steam-game-idler
              </li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              4. Third-Party Services
            </h2>

            <h3 className='text-base font-medium text-text-primary mb-3'>4.1 Steam Integration</h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              SGI integrates with Steam&apos;s official services and APIs. When using our
              application:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>We communicate with Steam Community and Steam Web API endpoints</li>
              <li>
                Your interactions are subject to{' '}
                <a
                  href='https://store.steampowered.com/privacy_agreement/'
                  className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  Steam&apos;s Privacy Policy
                </a>
              </li>
              <li>
                We only access Steam data that you explicitly authorize through Steam&apos;s
                authentication mechanisms
              </li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              4.2 Payment Processing (Stripe &amp; PayPal)
            </h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              PRO subscriptions are processed through one of two third-party payment processors,
              depending on which option you choose at checkout: Stripe or PayPal.
            </p>

            <p className='text-text-muted leading-relaxed mb-2'>
              <span className='text-text-primary font-medium'>If you pay with Stripe:</span>
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>
                Stripe collects and processes your payment information (credit card, billing
                address, etc.) directly
              </li>
              <li>
                We receive only a Stripe Customer ID reference and subscription status from Stripe
              </li>
              <li>We never have access to your full credit card numbers or banking details</li>
              <li>
                Your payment information is subject to{' '}
                <a
                  href='https://stripe.com/privacy'
                  className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  Stripe&apos;s Privacy Policy
                </a>
              </li>
              <li>Stripe is PCI-DSS compliant and uses industry-leading security practices</li>
            </ul>

            <p className='text-text-muted leading-relaxed mb-2'>
              <span className='text-text-primary font-medium'>If you pay with PayPal:</span>
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>
                PayPal collects and processes your payment information (PayPal account, linked card
                or bank account, etc.) directly
              </li>
              <li>
                We receive only a PayPal Payer ID reference, your email address, and subscription
                status from PayPal
              </li>
              <li>
                We never have access to your PayPal login credentials or linked card/bank details
              </li>
              <li>
                Your payment information is subject to{' '}
                <a
                  href='https://www.paypal.com/myaccount/privacy/fullpolicy'
                  className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  PayPal&apos;s Privacy Policy
                </a>
              </li>
            </ul>

            <p className='text-text-muted leading-relaxed mb-6'>
              For questions about payment processing or to update your payment information, you can
              manage your subscription through the Stripe customer portal or your PayPal account
              settings, whichever applies to you, accessible from the application&apos;s settings.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              4.3 Analytics and Advertising
            </h3>
            <p className='text-text-muted leading-relaxed'>
              <span className='text-text-primary font-medium'>Desktop Application:</span> SGI
              doesn&apos;t track how you use the app. The only thing we count is how many devices
              open it each day and month, which is described in section 1.5. Non-PRO users see a
              promotional image in the application&apos;s sidebar, loaded from our own content
              delivery network. No third-party advertising network is involved and no advertising
              cookies are set; clicking an image simply opens its link in your browser.
              <br />
              <br />
              <span className='text-text-primary font-medium'>Website:</span> Our website does not
              display advertisements. It uses Google Analytics to understand site traffic and usage
              trends, and Vercel Analytics to collect aggregated, non-personal usage statistics to
              help improve site performance and user experience. No personally identifiable
              information is collected by Vercel Analytics.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3 mt-6'>
              4.4 In-App Help Desk (Version 6.7.2 and Earlier)
            </h3>
            <p className='text-text-muted leading-relaxed'>
              Versions up to 6.7.2 have an in-app help desk, provided by a third-party live chat
              service, Chatway. Later versions don&apos;t include it. If you open the help desk,
              Chatway may collect your Steam username, Steam ID, application version, PRO
              subscription tier, installation type, and license key (if applicable) to help us
              assist you. This data is subject to{' '}
              <a
                href='https://chatway.app/privacy-policy'
                className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                target='_blank'
                rel='noopener noreferrer'
              >
                Chatway&apos;s Privacy Policy
              </a>
              .
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3 mt-6'>
              4.5 Subscription Verification Service
            </h3>
            <p className='text-text-muted leading-relaxed'>
              SGI periodically verifies your PRO subscription status with a dedicated verification
              service, sending a device fingerprint together with your Steam ID or license key (see
              section 1.5). This service is operated separately from, and is not part of, our public
              desktop application or website codebase (see section 7).
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3 mt-6'>4.6 Plugins</h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              Plugins are optional features that you choose to install. Most are made by independent
              developers, not by us. If you install one:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>
                It can only access what you allow when you install it, and never your Steam password
                or sign-in details
              </li>
              <li>
                It may send data to its developer or to other services. The permissions shown before
                you install it list the websites it can connect to. How that data is used is up to
                the plugin&apos;s developer, and isn&apos;t covered by this policy
              </li>
              <li>
                Its settings and data are stored on your device, and deleted from it when you remove
                the plugin
              </li>
              <li>
                SGI downloads plugins and the list of available ones from GitHub or Cloudflare, and
                regularly checks our service for plugins that have been turned off. These requests
                don&apos;t include your Steam account or which plugins you use, but downloading a
                plugin shows the host which one you requested
              </li>
              <li>
                When you install or rate a plugin, SGI sends our service the plugin&apos;s name,
                your rating and your device identifier, to count each device once. We only store a
                one-way hash made from the device and that plugin together, so we can&apos;t tell
                which plugins a device has. To limit misuse, we also keep a one-way hash of your IP
                address for up to two days
              </li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3 mt-6'>
              4.7 SGI Cloud Beta
            </h3>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>
                Hetzner provides the server, and Vercel the page for your phone. Like any web host,
                they can see the IP address you connect from
              </li>
              <li>
                Resend sends our emails about the beta, and receives your address if you entered one
              </li>
              <li>
                Your Cloud signs in to Steam from our server, so Steam sees our server&apos;s
                address and location for it
              </li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              5. Data Sharing and Disclosure
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              We do not sell, trade, or rent your personal information to third parties. We share
              your information only in the following limited circumstances:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>
                <span className='text-text-primary font-medium'>Steam API Communication:</span> Only
                the necessary data to communicate with Steam&apos;s official APIs for application
                functionality
              </li>
              <li>
                <span className='text-text-primary font-medium'>Payment Processing:</span> When you
                subscribe to PRO, your payment information is shared with Stripe or PayPal
                (whichever you choose) to process your subscription. We receive only subscription
                status and a customer/payer reference ID from them
              </li>
              <li>
                <span className='text-text-primary font-medium'>
                  Support and Verification Services:
                </span>{' '}
                If you use the in-app help desk in version 6.7.2 or earlier, or hold a PRO
                subscription, limited data is shared with our help desk provider (Chatway) and our
                subscription verification service, as described in sections 4.4 and 4.5
              </li>
              <li>
                <span className='text-text-primary font-medium'>Legal Requirements:</span> If
                required by law, legal process, or governmental request
              </li>
              <li>
                <span className='text-text-primary font-medium'>Security Purposes:</span> To protect
                the rights, property, or safety of SGI users or the public
              </li>
            </ul>
            <p className='text-text-muted leading-relaxed'>
              All third parties we work with are required to maintain appropriate security measures
              and use your information only for the purposes we specify.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              6. Data Export and Deletion
            </h2>

            <h3 className='text-base font-medium text-text-primary mb-3'>6.1 Data Export</h3>
            <p className='text-text-muted leading-relaxed mb-6'>
              SGI includes built-in functionality to export your settings and preferences. You can
              access this feature through the application&apos;s settings panel to create a backup
              of your configuration.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>6.2 Data Deletion</h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              You can delete your local application data at any time by:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-6'>
              <li>Using the &quot;Reset Settings&quot; feature in the application</li>
              <li>Uninstalling the application (which will remove all local data)</li>
              <li>Manually deleting the application data folder from your system</li>
            </ul>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              6.3 PRO Subscription Data Deletion
            </h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              If you wish to delete your PRO subscription data from our servers, you can:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted mb-4'>
              <li>
                Cancel your subscription and request data deletion by contacting us (see section 9)
              </li>
              <li>
                Submit a data deletion request by opening a support ticket on our Discord server
              </li>
            </ul>
            <p className='text-text-muted leading-relaxed mb-6'>
              Please note that we may retain certain information as required by law or for
              legitimate business purposes (such as billing records for tax purposes) even after you
              request deletion. We will respond to your deletion request within 30 days.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              6.4 Leaderboard Data Deletion
            </h3>
            <p className='text-text-muted leading-relaxed mb-6'>
              You can leave the leaderboard and delete your data from it at any time in the
              application, on the Leaderboard page.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>
              6.5 SGI Cloud Data Deletion
            </h3>
            <p className='text-text-muted leading-relaxed mb-6'>
              You can remove your account from the Cloud at any time in the application, on the
              Cloud page. To have your application deleted as well, contact us (see section 9). You
              can also end SGI Cloud&apos;s access yourself, by removing &ldquo;Steam Game Idler
              (Cloud)&rdquo; from the authorized devices in your Steam account&apos;s settings.
            </p>

            <h3 className='text-base font-medium text-text-primary mb-3'>6.6 Your Rights</h3>
            <p className='text-text-muted leading-relaxed mb-4'>
              Depending on your location, you may have the following rights regarding your data:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>
                <span className='text-text-primary font-medium'>Access:</span> Request a copy of the
                personal information we hold about you
              </li>
              <li>
                <span className='text-text-primary font-medium'>Correction:</span> Request
                correction of inaccurate or incomplete information
              </li>
              <li>
                <span className='text-text-primary font-medium'>Deletion:</span> Request deletion of
                your personal information (subject to legal obligations)
              </li>
              <li>
                <span className='text-text-primary font-medium'>Portability:</span> Request your
                data in a structured, commonly used format
              </li>
              <li>
                <span className='text-text-primary font-medium'>Objection:</span> Object to certain
                processing of your personal information
              </li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              7. Public Source Code Transparency
            </h2>
            <p className='text-text-muted leading-relaxed'>
              The Steam Game Idler desktop application and website both have enitely public source
              code. You can review their code, data handling practices, and security measures at our{' '}
              <a
                href='https://github.com/zevnda/steam-game-idler'
                className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                target='_blank'
                rel='noopener noreferrer'
              >
                GitHub repository
              </a>
              . This transparency lets you verify exactly how your data is handled by the
              application and website themselves. Our subscription verification service (section
              4.5), which processes only the data necessary to validate PRO subscription status, is
              operated separately and is not part of this public codebase. Neither are the servers
              of the leaderboard and SGI Cloud. While you are free to view, modify, and distribute
              the application&apos;s source code, our license does not permit circumventing the
              license key checks that this verification service relies on — see our Terms of Service
              for details.
            </p>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>
              8. Updates to This Policy
            </h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              We may update this Privacy Policy from time to time to reflect changes in our
              practices or for legal, operational, or regulatory reasons. We will notify users of
              any material changes through:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>Application updates with changelog notifications</li>
              <li>Updates to this page with a revised &quot;Last Updated&quot; date</li>
              <li>Announcements in our GitHub repository</li>
            </ul>
          </section>

          <section>
            <h2 className='text-xl font-semibold text-text-primary mb-4'>9. Contact Information</h2>
            <p className='text-text-muted leading-relaxed mb-4'>
              If you have any questions, concerns, or requests regarding this Privacy Policy or our
              data practices, please contact us:
            </p>
            <ul className='list-disc pl-6 space-y-2 text-text-muted'>
              <li>
                <span className='text-text-primary font-medium'>Email:</span>{' '}
                contact@steamgameidler.com (for data requests, including PRO subscription data
                deletion)
              </li>
              <li>
                <span className='text-text-primary font-medium'>GitHub Issues:</span>{' '}
                <a
                  href='https://github.com/zevnda/steam-game-idler/issues'
                  className='text-accent hover:opacity-80 transition-opacity duration-150 underline underline-offset-2'
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  Report an issue or ask questions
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
            <h2 className='text-xl font-semibold text-text-primary mb-4'>10. Consent</h2>
            <p className='text-text-muted leading-relaxed'>
              By using Steam Game Idler or visiting our website, you consent to the collection and
              use of your information as described in this Privacy Policy. If you do not agree with
              this policy, please do not use our application or website.
            </p>
          </section>

          <section className='pt-6' style={{ borderTop: '1px solid var(--color-border)' }}>
            <p className='text-xs text-text-muted text-center'>
              This Privacy Policy is effective as of the date last updated above and applies to all
              users of Steam Game Idler.
            </p>
          </section>
        </div>
      </div>

      <LandingFooter />
    </div>
  )
}
