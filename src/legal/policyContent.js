// Customer-facing Parts A–E extracted from MyParkShare_Terms_and_Policies_Draft.docx.
// Native source SHA-256: 58d720bd165b73d7b956a493f00d0c9a372fa483a6de76c1925cd5d88a4ab97e.
// E2/E6 include the requested factual privacy clarifications for QA review.
// The introduction, internal Part F and drafting references are intentionally excluded.
export const LEGAL_DRAFT_VERSION = '2027-01-01-draft';

function freezePolicy(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezePolicy);
    Object.freeze(value);
  }
  return value;
}

export const LEGAL_DRAFT_DOCUMENTS = freezePolicy([
  {
    "id": "terms",
    "title": "Terms of Service",
    "slug": "/terms",
    "sections": [
      {
        "id": "A1",
        "title": "Who we are and what these Terms cover",
        "blocks": [
          {
            "type": "paragraph",
            "text": "ESKA Technologies Inc. operates MyParkShare at www.myparkshare.ca. In these Terms, “ESKA,” “MyParkShare,” “we,” “us” and “our” mean ESKA Technologies Inc. The “Platform” means our website and related booking, payment, communication and support services. A “Host” offers a private driveway or other parking space. A “Driver” books or uses parking, including through guest checkout. A “Reservation” is a confirmed booking for an identified space and period."
          },
          {
            "type": "paragraph",
            "text": "These Terms govern your relationship with ESKA. The Payments and Host Payout Policy, Cancellation, Refund and Booking Problems Policy, and Parking Safety, Insurance and Liability Policy form part of these Terms. Our Privacy Policy separately explains our information practices. You must have an opportunity to review the applicable documents before accepting them when booking or becoming a Host."
          }
        ]
      },
      {
        "id": "A2",
        "title": "Your legal rights and the order of documents",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Nothing in these documents excludes or restricts a right, remedy, warranty or obligation that applicable law does not allow the parties to exclude or restrict. Mandatory consumer and privacy protections continue to apply."
          },
          {
            "type": "paragraph",
            "text": "If provisions conflict, mandatory law applies first. The Cancellation Policy controls cancellation and refund matters; the Payments Policy controls payment administration; Part D controls liability limitations. A Reservation’s accepted price, times, space and cancellation version remain binding for that Reservation. Host rules apply only if disclosed before payment, lawful and consistent with these documents. A Host cannot introduce a new charge or material restriction after confirmation without the Driver’s agreement."
          }
        ]
      },
      {
        "id": "A3",
        "title": "The marketplace and the parking agreement",
        "blocks": [
          {
            "type": "paragraph",
            "text": "ESKA provides tools for Hosts and Drivers to find each other, reserve parking and administer payments. The Host supplies the parking. On confirmation, the Host and Driver enter into a parking agreement covering the selected space, confirmed arrival and departure, accepted price, disclosed access rules and applicable booking policies."
          },
          {
            "type": "paragraph",
            "text": "Hosts and Drivers agree that the applicable parking-use, booking, payment/refund and safety provisions in this package also govern their direct parking agreement. Provisions concerning ESKA’s own services govern the separate relationship with ESKA."
          },
          {
            "type": "paragraph",
            "text": "ESKA is not the supplier of the Host’s parking space and does not routinely inspect or maintain it. A listing or onboarding review is not a certification of ownership, safety, legality or insurance coverage. ESKA remains responsible for its own services and legally imposed obligations. Hosts are independent providers; these Terms do not make them ESKA employees or partners."
          },
          {
            "type": "paragraph",
            "text": "ESKA’s authority to administer payments, refunds and related adjustments is limited to the Payments Policy and applicable law. A support decision administers the Platform’s policies; it does not conclusively determine anyone’s legal liability."
          }
        ]
      },
      {
        "id": "A4",
        "title": "Eligibility and accurate information",
        "blocks": [
          {
            "type": "paragraph",
            "text": "You must be at least 18 and have reached the age of majority where you live to book or host. You must have authority to enter the transaction and use the selected payment method. Drivers must be entitled to use and park their vehicle. Businesses must ensure that anyone acting for them has authority to do so."
          },
          {
            "type": "paragraph",
            "text": "Provide accurate information and correct errors promptly. Do not use another person’s account or identity without authority. We may request information reasonably necessary to confirm eligibility, prevent fraud or meet legal obligations, and explain its purpose when collected."
          }
        ]
      },
      {
        "id": "A5",
        "title": "Accounts and guest checkout",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Registered users must protect their credentials and report suspected unauthorized access. You are responsible for your own authorized activity; these Terms do not automatically make you liable for every unauthorized transaction."
          },
          {
            "type": "paragraph",
            "text": "Where guest checkout is available, a Driver can book without creating an account or password. Guest checkout requires an email address, vehicle make, model, colour and licence plate, and acceptance of the booking terms. Additional information may be requested where necessary and explained at collection. Using guest checkout does not create a normal MyParkShare account or subscribe you to optional marketing."
          },
          {
            "type": "paragraph",
            "text": "Guest reservation access is provided through a private email link. Keep it confidential because someone with access may be able to view or manage that Reservation. Contact support if the link is lost or exposed. Guest access includes available reservation-management functions; it does not include account-only messaging or reviews. Guests can contact support at info@myparkshare.ca. Account creation later does not automatically place earlier guest Reservations into account history."
          }
        ]
      },
      {
        "id": "A6",
        "title": "Reviewing and confirming a booking",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Before payment, review the location, selected space, vehicle restrictions, arrival and departure, property time zone, access instructions, total charge and cancellation deadline. Correct errors before submitting. If anything material is unclear, contact the Host through an available feature or contact support before booking."
          },
          {
            "type": "paragraph",
            "text": "A map result, grid selection, quote, temporary hold or payment-return screen is not itself a confirmed Reservation. Confirmation follows successful payment and the Platform’s verification of the booking. Do not park while a booking is unpaid or pending. If a payment appears successful but confirmation is missing, contact support before paying again."
          },
          {
            "type": "paragraph",
            "text": "The confirmation must identify the booked space, times, total and applicable cancellation terms. Retain it with the terms accepted for the Reservation. A sample listing, aerial image or parking grid helps identify a space but is not a survey or a guarantee that a particular vehicle fits."
          }
        ]
      },
      {
        "id": "A7",
        "title": "Booking periods and permitted use",
        "blocks": [
          {
            "type": "paragraph",
            "text": "A Reservation covers one continuous start-to-end interval. The rate labels below describe pricing units. They do not extend the confirmed parking interval."
          },
          {
            "type": "table",
            "headers": [
              "Rate label",
              "Meaning for pricing"
            ],
            "rows": [
              [
                "Hourly",
                "An hourly rate, with eligible durations priced in 15-minute increments."
              ],
              [
                "Daily",
                "A price cap covering 24 elapsed hours."
              ],
              [
                "Weekly",
                "A price cap covering 168 elapsed hours."
              ],
              [
                "Monthly",
                "A price cap to the corresponding local date and clock time in the next month; if that date does not exist, the final day of that month is used. It is not a fixed 30-day period."
              ]
            ]
          },
          {
            "type": "paragraph",
            "text": "The checkout quote determines which enabled rates or combination apply. Minimum stays depend on the shortest rate enabled by the Host; available minimum and maximum departure times are shown during booking. Daylight saving changes can affect the relationship between elapsed hours and local clock times. Rely on the confirmed arrival and departure at the parking property, rather than assuming a rate label changes those times."
          },
          {
            "type": "paragraph",
            "text": "A Reservation grants permission to park the booked vehicle in the selected space during that interval, subject to disclosed access rules. It does not authorize residential occupation, sleeping in a vehicle, vehicle repairs or unrelated storage. The parties intend a limited parking permission; any rights that arise under mandatory law depend on the actual arrangement and remain unaffected by that label."
          },
          {
            "type": "paragraph",
            "text": "Daily, weekly and monthly prices are for a single Reservation, not a subscription. There is no automatic renewal or recurring entitlement. A later Reservation requires a new confirmation and availability check. Leaving temporarily does not extend the departure time; return access remains subject to the access restrictions disclosed before payment."
          }
        ]
      },
      {
        "id": "A8",
        "title": "Changes and additional time",
        "blocks": [
          {
            "type": "paragraph",
            "text": "You may request additional time through the available booking-management tools. An extension is effective only when availability is checked, any extra payment is completed and the new departure is confirmed. Even an extension priced at zero dollars needs confirmation. A daily, weekly or monthly cap does not give you unused time automatically."
          },
          {
            "type": "paragraph",
            "text": "Eligible extensions use the accepted booking tariff. The extra price is the difference between the previous and extended whole-Reservation quotes, including the difference in service fees. The Reservation retains its accepted cancellation-policy version after an extension. An extension does not restart its cancellation window."
          },
          {
            "type": "paragraph",
            "text": "Contact support for other changes, such as a different space, vehicle, arrival time or shortened stay, when the Platform does not provide a change function. A message or informal agreement does not update the booking record or guarantee a refund. Hosts must not substitute a different space without the Driver’s agreement and a properly recorded change."
          }
        ]
      },
      {
        "id": "A9",
        "title": "Host responsibilities",
        "blocks": [
          {
            "type": "paragraph",
            "text": "As a Host, you must:"
          },
          {
            "type": "list",
            "items": [
              "Have the right to offer the space and obtain necessary owner, landlord, condominium or other permissions.",
              "Check and comply with applicable zoning, municipal parking rules, permits, contracts and insurance requirements.",
              "Describe the space, grid position, usable dimensions, vehicle limits, access route, operating hours and restrictions accurately. Use images you have permission to publish and disclose material limitations of aerial images or diagrams.",
              "Keep availability and prices current, honour confirmed Reservations and keep the selected space and lawful access available for the booked interval.",
              "Take reasonable care to provide safe conditions, maintain access, address snow and ice where required, and disclose hazards promptly. A warning does not replace a duty imposed by law.",
              "Complete required Stripe onboarding and provide accurate payout and legally required tax information. Use Driver information only to fulfil or resolve the Reservation or meet legal obligations."
            ]
          },
          {
            "type": "paragraph",
            "text": "Tell affected Drivers and support promptly if a space becomes unavailable or unsafe. Do not ask a Driver to cancel to conceal a Host cancellation, collect undisclosed fees, or remove a vehicle solely on the basis of an unresolved payment or damage allegation."
          }
        ]
      },
      {
        "id": "A10",
        "title": "Driver responsibilities",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Drivers must park only the booked vehicle in the confirmed space, follow lawful disclosed access rules, keep neighbouring spaces and public access clear, and leave by the confirmed departure. Verify that the vehicle fits before entering. Stop and contact support if entry appears unsafe or the selected space cannot be identified."
          },
          {
            "type": "paragraph",
            "text": "Do not enter other parts of the property, share access codes publicly, abandon a vehicle, store hazardous materials, or use the space for unlawful activities. Secure your vehicle and valuables. You are responsible for loss or damage to the extent caused by your breach, negligence or unlawful conduct, as determined under applicable law; another party’s responsibility is not transferred to you merely because you booked parking."
          },
          {
            "type": "paragraph",
            "text": "If you arrange parking for another authorized driver, ensure that person receives the space details and rules. You remain responsible for the obligations you undertake. These Terms do not impose obligations on a non-party merely by referring to them."
          }
        ]
      },
      {
        "id": "A11",
        "title": "Overstays, blocked access and towing",
        "blocks": [
          {
            "type": "paragraph",
            "text": "If you may be late, request an extension before departure. Availability is not guaranteed. If extra time is declined, arrange to remove the vehicle promptly and contact support if that is impossible. No grace period is implied unless expressly confirmed."
          },
          {
            "type": "paragraph",
            "text": "An overstay may lead to a claim for lawful, reasonable parking charges or actual losses. These Terms do not authorize an undisclosed penalty or automatic card charge for an unverified allegation. Any proposed extra charge must have a disclosed contractual or legal basis and be explained with an opportunity to respond."
          },
          {
            "type": "paragraph",
            "text": "Hosts must follow applicable law for any towing or removal, including required notices, permissions and authorized providers. Platform wording alone does not authorize towing, immobilization or seizure. Contact the Driver and support where reasonably practicable; use appropriate emergency services for an immediate safety emergency. Responsibility for removal costs depends on the facts and applicable law."
          }
        ]
      },
      {
        "id": "A12",
        "title": "Cancellations, refunds and parking problems",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Part C states the ordinary cancellation rules and how to report an inaccessible, occupied, unsafe or materially misdescribed space. Statutory cancellation and refund rights take priority. A policy deadline for an ordinary change of plans does not remove a remedy for non-performance or another legally protected claim."
          }
        ]
      },
      {
        "id": "A13",
        "title": "Content, photos and reviews",
        "blocks": [
          {
            "type": "paragraph",
            "text": "You retain ownership of content you provide and confirm you have the rights and permissions needed to provide it. You grant ESKA a non-exclusive, royalty-free licence to store, reproduce, resize and display it as reasonably needed to operate the Platform and show your listing or review. Separate permission will be obtained for materially different uses where required. We may retain necessary records for existing Reservations, disputes and legal obligations after public content is removed."
          },
          {
            "type": "paragraph",
            "text": "Reviews must describe genuine experience, distinguish opinion from factual allegations and comply with law. Do not post threats, private information, discriminatory abuse, fabricated reviews or content you lack rights to use. We may remove content for a documented policy or legal reason, but an unfavourable rating alone is not a reason for removal. Review eligibility depends on the functions available to your account."
          }
        ]
      },
      {
        "id": "A14",
        "title": "Prohibited conduct",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Do not create false listings or bookings, impersonate others, discriminate unlawfully, harass people, misuse personal information, interfere with the Platform, access information without authority, or evade lawful security controls. Do not divert a booking introduced through MyParkShare to off-platform payment to avoid the disclosed service fee. This does not prevent lawful communication about access or the exercise of legal rights."
          }
        ]
      },
      {
        "id": "A15",
        "title": "Suspension, termination and existing Reservations",
        "blocks": [
          {
            "type": "paragraph",
            "text": "We may restrict content, bookings or accounts where reasonably necessary to address fraud, safety, legal requirements, a material breach or repeated failure to honour Reservations. We will normally explain the reason and how to seek review, unless doing so is unlawful or would undermine a necessary investigation or immediate protective action."
          },
          {
            "type": "paragraph",
            "text": "You may stop using the Platform and request account closure. Closure does not itself cancel a Reservation or extinguish an amount lawfully owed. We will explain how existing Reservations and any eligible refunds will be handled. Restrictions do not permit us to retain amounts the law or these policies require us to refund."
          }
        ]
      },
      {
        "id": "A16",
        "title": "Service availability and liability",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Online services, maps and third-party information may be unavailable or inaccurate. We do not promise uninterrupted operation or independently verified listings. These statements do not remove a Host’s obligation to supply confirmed parking, ESKA’s own obligations, or applicable statutory standards. Part D contains the coordinated liability provisions; no broader exclusion is created by this section."
          }
        ]
      },
      {
        "id": "A17",
        "title": "Complaints, governing law and courts",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Contact info@myparkshare.ca with the booking reference and a description of the issue. We may request relevant records and help the parties resolve it. Neither contacting support nor participating in voluntary resolution waives a legal remedy or pauses a statutory deadline unless the law or a separate valid agreement provides otherwise."
          },
          {
            "type": "paragraph",
            "text": "Ontario law and applicable federal Canadian law govern ESKA’s agreement with you, subject to mandatory protections that apply where you live or where the transaction occurs. Ontario courts have jurisdiction where lawfully permitted; this does not require a consumer to give up a right to bring proceedings in another competent court. These Terms impose no mandatory pre-dispute arbitration or class-action waiver. The parties may agree to mediation or arbitration after a dispute arises where lawful. Small claims, regulator and other nonwaivable rights are preserved."
          }
        ]
      },
      {
        "id": "A18",
        "title": "Changes and general terms",
        "blocks": [
          {
            "type": "paragraph",
            "text": "We will date updated terms and provide reasonable notice of material changes, obtaining fresh acceptance where required. New terms apply prospectively. We will not change an existing Reservation’s confirmed price or interval, or reduce its accepted cancellation protection, without the required agreement. New uses of personal information require any notice or consent required by privacy law."
          },
          {
            "type": "paragraph",
            "text": "If a provision is unenforceable, it applies only to the extent permitted by law and the remaining provisions continue where legally possible. A failure to enforce a term once does not waive it generally. These Terms give no third party rights except where expressly stated or required by law."
          },
          {
            "type": "paragraph",
            "text": "Contact ESKA Technologies Inc., operator of MyParkShare, in Vaughan, Ontario, at info@myparkshare.ca."
          }
        ]
      }
    ]
  },
  {
    "id": "payments",
    "title": "Payments and Host Payout Policy",
    "slug": "/payments",
    "sections": [
      {
        "id": "B1",
        "title": "Prices, fees and currency",
        "blocks": [
          {
            "type": "paragraph",
            "text": "All amounts are in Canadian dollars unless checkout expressly says otherwise. The Driver pays the parking subtotal, a MyParkShare service fee currently equal to 15% of that subtotal, and any applicable taxes identified in the total. Calculations are rounded to cents. The service fee is added to the parking subtotal. Your card issuer may apply its own currency-conversion charges."
          },
          {
            "type": "paragraph",
            "text": "The complete total and material pricing conditions must be available before the Driver commits to payment. Hosts must disclose permitted extra charges before booking. No undisclosed cash payment, access charge or mandatory add-on may be demanded on arrival. Fee changes affect future accepted quotes, not charges already confirmed."
          }
        ]
      },
      {
        "id": "B2",
        "title": "How the parking subtotal is calculated",
        "blocks": [
          {
            "type": "paragraph",
            "text": "The Platform compares the Host’s enabled rates for the requested continuous interval and quotes an eligible combination, including a cap that can cover a partial final pricing unit. Minimum stays and supported booking lengths still apply. The rate definitions in A7 apply. Paying a price cap does not reserve any time after the confirmed departure."
          },
          {
            "type": "paragraph",
            "text": "For example, where an hourly option permits an eight-hour Reservation, a quote using a daily cap still permits only the eight confirmed hours. An extension may be free because a cap has already been reached, but the Driver must obtain confirmation before using that extra time."
          }
        ]
      },
      {
        "id": "B3",
        "title": "Payment authorization and confirmation",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Bookings are paid upfront through Stripe. By confirming a payment, you authorize collection of the displayed total for that booking or extension. We do not treat an unsuccessful or pending payment as confirmed parking. Report duplicate or unexplained charges to support. These Terms do not give general authority to charge a saved card for unspecified future penalties, damage or towing claims."
          },
          {
            "type": "paragraph",
            "text": "ESKA uses Stripe Connect to facilitate payments for Hosts and collect the MyParkShare application fee. Hosts authorize the payment instructions needed to administer confirmed bookings and lawful refunds or adjustments under these policies. Hosts must accept Stripe’s applicable connected-account terms during onboarding. Drivers are not required to become Stripe connected accounts merely to book parking."
          }
        ]
      },
      {
        "id": "B4",
        "title": "Host proceeds and bank payouts",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Host proceeds are the parking amounts collected for the Host, adjusted for Stripe processing and applicable account fees, authorized refunds, disputes, taxes and other clearly disclosed lawful adjustments. The Driver-paid MyParkShare fee is collected separately as the application fee within the payment flow."
          },
          {
            "type": "paragraph",
            "text": "Funds availability and bank payouts depend on Stripe’s account verification, balance, payout schedule, reserve or risk restrictions, and bank processing. MyParkShare does not promise that funds are held until parking is completed, that every charge is immediately withdrawable, or that a payout will arrive on a fixed date. A payout does not remove later refund or chargeback responsibilities."
          }
        ]
      },
      {
        "id": "B5",
        "title": "Refund administration and processing fees",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Refund entitlement is governed by Part C and mandatory law. Approved refunds go to the original payment method where supported. Provider or bank processing may delay their appearance; a request or approval is not proof that money has settled. Contact support if an expected refund is missing."
          },
          {
            "type": "paragraph",
            "text": "An eligible full refund includes the parking amount, MyParkShare service fee and refundable taxes attributable to that payment. An eligible partial refund includes the corresponding service-fee portion and applicable tax adjustment. An unrecovered Stripe processing fee is not deducted from a Driver’s otherwise eligible full refund."
          },
          {
            "type": "paragraph",
            "text": "Refund entitlements are cumulative: amounts already refunded count toward the total due and are not paid a second time. Support must reconcile all affected initial and extension payments before describing the entire Reservation as fully refunded."
          },
          {
            "type": "paragraph",
            "text": "For eligible ordinary Driver cancellations, ESKA bears the corresponding actual unrecovered original Stripe processing fee through the Host reimbursement process. For Host cancellations, verified Host failures and Host-funded goodwill refunds, the Host bears that cost. For ESKA error or an ESKA-approved exception funded by ESKA, ESKA bears it. This allocation does not reimburse unrelated account, currency-conversion or other provider fees. Refunds spanning an initial payment and paid extensions require reconciliation of each payment."
          }
        ]
      },
      {
        "id": "B6",
        "title": "Disputes and adjustments",
        "blocks": [
          {
            "type": "paragraph",
            "text": "We may provide relevant booking and payment records to Stripe or a card issuer to respond to a dispute, consistently with the Privacy Policy. Hosts must cooperate with reasonable evidence requests. Stripe or a bank may impose a reserve, reverse a charge or apply fees under its terms."
          },
          {
            "type": "paragraph",
            "text": "We will explain material Platform-administered adjustments and the reason for them, subject to lawful restrictions. We will not knowingly collect the same loss twice. Nothing here limits a Driver’s statutory or card-issuer rights or makes a support finding a final legal judgment."
          }
        ]
      },
      {
        "id": "B7",
        "title": "Tax responsibilities",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Hosts must assess and meet their applicable registration, income-tax and sales-tax obligations and provide accurate information needed for lawful collection and reporting. ESKA retains its own collection, remittance, recordkeeping, seller due-diligence and reporting duties wherever the law imposes them. Neither party transfers those legal duties simply by accepting this policy."
          },
          {
            "type": "paragraph",
            "text": "Where required, we may collect seller identification, tax residence and tax identifiers through an appropriate secure process, and report relevant Host, property and payment information to tax authorities. We will explain required information at collection. A “monthly” price does not itself determine whether parking is exempt from GST/HST. Obtain professional advice about your circumstances."
          }
        ]
      }
    ]
  },
  {
    "id": "cancellations",
    "title": "Cancellation, Refund and Booking Problems Policy",
    "slug": "/cancellations",
    "sections": [
      {
        "id": "C1",
        "title": "Which cancellation terms apply",
        "blocks": [
          {
            "type": "paragraph",
            "text": "The policy version accepted at checkout stays attached to that Reservation, including after an extension. A later policy update does not remove that protection. Older Reservations keep their accepted terms. The rules below describe the proposed policy for new Reservations accepting this package."
          },
          {
            "type": "paragraph",
            "text": "All deadlines relate to the confirmed arrival at the parking property, with the time zone shown in the booking. Ordinary cancellation eligibility is based on elapsed time. Mandatory cancellation, refund and other consumer rights apply independently of this schedule."
          }
        ]
      },
      {
        "id": "C2",
        "title": "Scheduled bookings and ordinary changes of plans",
        "blocks": [
          {
            "type": "table",
            "headers": [
              "Original scheduled Reservation",
              "Notice needed before arrival",
              "Eligible ordinary cancellation refund"
            ],
            "rows": [
              [
                "Less than 168 elapsed hours",
                "At least 1 hour",
                "Full amount paid, including service fee and refundable taxes."
              ],
              [
                "168 elapsed hours or longer",
                "At least 24 hours",
                "Full amount paid, including service fee and refundable taxes."
              ]
            ]
          },
          {
            "type": "paragraph",
            "text": "A request made exactly at the applicable deadline qualifies. For an extension, the accepted cancellation rule remains the original rule; crossing seven days does not replace it. Cancellation is recorded through the Platform or support. For a written request to support clearly identifying the Reservation and asking to cancel, timely notice is assessed when support receives the request, subject to verifying its authenticity. A later staff response does not turn timely notice into late notice. A message to a Host alone does not record a cancellation."
          },
          {
            "type": "paragraph",
            "text": "Use the cancellation function in your account or private guest reservation page where available. A paid extension, earlier partial refund or other case requiring reconciliation may need support handling even if a refund remains due. Contact support before the deadline if the self-service function is unavailable and retain the timestamped request or error evidence. A Platform failure will be considered when assessing timely notice."
          }
        ]
      },
      {
        "id": "C3",
        "title": "Later cancellations, Book Now and early departures",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Requests after the ordinary cancellation deadline require support review. A refund is not guaranteed merely because a Driver changes plans, arrives late, leaves early or does not use an otherwise available space. Support may approve a refund based on the reason, the circumstances, the Host’s agreement or a legal entitlement."
          },
          {
            "type": "paragraph",
            "text": "Book Now parking begins immediately after successful payment and confirmation. The advance-notice cancellation schedule does not create a cooling-off period for Book Now. Contact support for refund requests. Statutory rights and remedies for payment error, non-performance or other legally protected grounds remain available."
          }
        ]
      },
      {
        "id": "C4",
        "title": "Host cancellations",
        "blocks": [
          {
            "type": "paragraph",
            "text": "A Host who cannot honour a Reservation must cancel through the available Host function or contact support immediately. If the Host cancels before the Reservation begins, the Driver receives a full refund of the affected parking payment, service fee and refundable taxes. Where extensions were paid separately, support will reconcile the affected payments."
          },
          {
            "type": "paragraph",
            "text": "A Host must not describe an unavailable space as a Driver change of plans. Repeated or unjustified failures may result in listing restrictions or suspension after review. This policy does not promise a replacement space or reimbursement of every alternative travel or parking cost; applicable legal remedies remain unaffected."
          }
        ]
      },
      {
        "id": "C5",
        "title": "Occupied, inaccessible, unsafe or inaccurate spaces",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Report a problem promptly through an available booking function or info@myparkshare.ca. Include the reference, time, description and reasonably available evidence, such as a photo taken safely. Do not enter an unsafe area, obstruct traffic or confront someone to collect evidence. An access report alone does not cancel the Reservation or establish anyone’s fault."
          },
          {
            "type": "paragraph",
            "text": "Support will consider the listing and accepted instructions, the parties’ explanations, access records and available evidence. The Host should have a reasonable opportunity to resolve the issue where it is safe and practical. A Driver need not continue unsafe use while review occurs."
          },
          {
            "type": "paragraph",
            "text": "If review establishes that the Host provided no usable parking for any of the reserved interval, the Driver is entitled to a full refund of the affected Reservation payment, service fee and refundable taxes. If only part of the reserved use was lost, the Driver is entitled to an appropriate partial refund reflecting the loss, with the corresponding fee and tax adjustment. A proportionate method must be explained; a mathematical time fraction is not mandatory where it would be unfair or legally insufficient. Previous refunds count toward these amounts. These remedies do not reduce any additional entitlement under law."
          }
        ]
      },
      {
        "id": "C6",
        "title": "Disruptions and refund decisions",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Severe weather, road closures or emergencies may justify support review but do not automatically produce the same outcome in every case. Consider whether parking could lawfully and safely be supplied, what use was lost and the parties’ legal rights. This policy does not provide travel insurance or a damage-protection programme."
          },
          {
            "type": "paragraph",
            "text": "We will communicate the basis of a review decision. You may ask support to reconsider it with additional relevant information. A goodwill partial refund does not cancel or shorten a Reservation unless that is expressly agreed and recorded. For damage and towing disputes, Part D and A11 apply. Contacting support does not extend legal filing deadlines."
          }
        ]
      }
    ]
  },
  {
    "id": "liability",
    "title": "Parking Safety, Insurance and Liability Policy",
    "slug": "/liability",
    "sections": [
      {
        "id": "D1",
        "title": "Reasonable precautions and each party’s responsibility",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Private parking involves risks such as vehicle movement, surface defects, weather, property damage and theft. Drivers should assess access, park carefully and secure their vehicle. Hosts must take reasonable care in providing the space and access, disclose material hazards, and comply with their legal duties. Both parties must report serious hazards and avoid preventable harm."
          },
          {
            "type": "paragraph",
            "text": "Responsibility depends on the relevant conduct, duties and applicable law. The Driver does not automatically assume every loss, and the Host is not automatically liable for every incident. ESKA does not assume a Host’s property-maintenance role merely by listing parking, but remains responsible for its own legally imposed duties and conduct."
          }
        ]
      },
      {
        "id": "D2",
        "title": "Insurance and services provided",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Hosts must check with their insurer whether paid parking is covered and obtain appropriate cover or permissions for their activity. Drivers should maintain legally required vehicle insurance and understand applicable exclusions. Personal home or vehicle insurance may not cover every commercial-use or parking claim."
          },
          {
            "type": "paragraph",
            "text": "ESKA does not provide insurance, a damage guarantee, vehicle custody, valet service or security monitoring as part of an ordinary Reservation. Any separately introduced protection would need express terms identifying the provider, cover, exclusions and claims process. These statements do not override obligations arising from actual conduct or mandatory law."
          }
        ]
      },
      {
        "id": "D3",
        "title": "Incident and damage claims",
        "blocks": [
          {
            "type": "paragraph",
            "text": "For injury or an immediate danger, seek appropriate emergency assistance first. Then notify support and the other party when safe. Preserve relevant photos, messages, receipts and insurer information without collecting or disclosing unnecessary personal information."
          },
          {
            "type": "paragraph",
            "text": "A damage or overstay claim must explain the alleged conduct, amount and evidence. The other party must have a reasonable opportunity to respond. Reasonable repair costs, causation, depreciation, insurance recovery and any legal duty to reduce loss should be considered. These Terms do not authorize ESKA to decide fault conclusively or automatically charge a card for a disputed claim. Parties retain access to insurers, courts and other lawful remedies."
          }
        ]
      },
      {
        "id": "D4",
        "title": "Limits on ESKA’s liability",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Nothing excludes or limits ESKA’s liability for fraud, deliberate misconduct, gross negligence, death or personal injury caused by ESKA’s negligence, or any liability that cannot lawfully be limited. Nothing reduces a mandatory consumer remedy, an eligible refund, or an amount properly payable to a Host. This section does not release a Host or Driver from their own legal responsibility."
          },
          {
            "type": "paragraph",
            "text": "For other claims, only to the extent permitted by applicable law, ESKA is not liable for indirect or consequential loss, lost business profits or lost business opportunities. For those other legally limitable claims, ESKA’s total liability arising from the same event or related events is limited to the greater of CAD $100 and the MyParkShare service fees paid by the affected user to ESKA in the preceding 12 months."
          },
          {
            "type": "paragraph",
            "text": "An exclusion is not a representation that every loss described by it is legally excludable. A court or other competent body may determine the applicable rights and remedies. ESKA’s use of a third-party provider does not remove ESKA’s own nonwaivable responsibilities."
          }
        ]
      },
      {
        "id": "D5",
        "title": "Proportionate indemnity",
        "blocks": [
          {
            "type": "paragraph",
            "text": "To the extent permitted by law, a user must reimburse ESKA for a third party’s established claim and reasonable associated defence costs to the extent caused by that user’s material breach of these Terms, negligence or unlawful conduct. This does not cover a claim to the extent caused by ESKA’s own negligence, breach or misconduct, and does not make a consumer give up a nonwaivable protection."
          },
          {
            "type": "paragraph",
            "text": "ESKA must give reasonably prompt notice of a claim, allow meaningful participation in its defence and act reasonably to reduce loss. No settlement may impose an admission or non-monetary obligation on a user without that user’s consent. An unresolved allegation alone is not an established reimbursement obligation."
          }
        ]
      }
    ]
  },
  {
    "id": "privacy",
    "title": "Privacy Policy",
    "slug": "/privacy",
    "sections": [
      {
        "id": "E1",
        "title": "Who is responsible",
        "blocks": [
          {
            "type": "paragraph",
            "text": "ESKA Technologies Inc. operates MyParkShare and is responsible for personal information handled in providing the Platform. This policy applies to browsing, Host and Driver accounts, guest Reservations, payments, booking support and related communications. Contact info@myparkshare.ca and identify your request as a privacy matter."
          }
        ]
      },
      {
        "id": "E2",
        "title": "Information used to provide the service",
        "blocks": [
          {
            "type": "paragraph",
            "text": "For registered users, we collect the account and profile information they submit, authentication details and relevant preferences. For guest checkout, we collect email, vehicle make, model, colour and licence plate; vehicle body type is optional. Guest booking does not require a normal account or password. Information later provided to support forms part of the service record."
          },
          {
            "type": "paragraph",
            "text": "We retain booking references, selected space, property location, arrival and departure, accepted quote and policy versions, changes, cancellation and refund records. We also handle messages, reviews and listing information where those functions are used. Host records include the information supplied for onboarding, listing authority and payout eligibility. Legally required seller-identification and tax information may be requested separately for due diligence and reporting. Host applications may include supporting documents showing ownership or authority to offer the space. These documents are stored privately in Supabase for authorized staff review and are not displayed with public listings."
          },
          {
            "type": "paragraph",
            "text": "Stripe collects payment-card details through its payment interface. MyParkShare receives transaction information needed to administer the booking, such as payment identifiers, amounts, status and refund or dispute records. MyParkShare does not store full card numbers or card security codes. Hosts’ identity and banking information submitted directly to Stripe is also governed by Stripe’s privacy practices. Stripe also receives booking and vehicle metadata, including the licence plate, for payment administration."
          }
        ]
      },
      {
        "id": "E3",
        "title": "Technical information and location",
        "blocks": [
          {
            "type": "paragraph",
            "text": "We process the technical information needed to deliver and protect the service, including IP address, device/browser information, request and error records, session identifiers and security or fraud-prevention records. Cookies and similar technologies maintain sign-in or private guest access and payment or security functions."
          },
          {
            "type": "paragraph",
            "text": "If you allow device location access, it can be used to find nearby parking. You can decline it and search by a typed location instead. Booking a particular space also records that property and booking time, independently of device-location permission. Optional analytics or marketing technologies require an appropriate separate explanation and choice where required; accepting a Reservation is not blanket permission for unrelated tracking."
          }
        ]
      },
      {
        "id": "E4",
        "title": "Why information is used",
        "blocks": [
          {
            "type": "paragraph",
            "text": "We use the relevant information to show listings and quotes, create and manage accounts or guest Reservations, identify the booked vehicle, deliver private booking access, administer payments and payouts, send operational notices, provide support, investigate fraud and disputes, maintain service reliability, and meet legal recordkeeping and reporting duties."
          },
          {
            "type": "paragraph",
            "text": "We limit collection and use to purposes that are reasonable and appropriate in the circumstances. We request any consent required by law. Necessary booking communications are separate from optional promotional messages. Booking alone is not an opt-in to optional marketing; any applicable unsubscribe or consent choices must be honoured. We do not sell personal information."
          }
        ]
      },
      {
        "id": "E5",
        "title": "What other users can see",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Host listings display the published driveway photos, title, address, location and listing details to people browsing parking. Hosts should avoid putting private documents, access credentials, faces or unrelated personal information in public images or text. Sample aerial grids do not establish exact boundaries or vehicle suitability."
          },
          {
            "type": "paragraph",
            "text": "For a Reservation, the Host receives booking and vehicle information needed to identify the parked vehicle, including make, model, colour and licence plate. Necessary contact or support information may be shared to fulfil the Reservation, investigate a problem or meet legal obligations. Drivers receive relevant listing, access and Host information needed for their booking. Contact details and vehicle plates are not public review content."
          },
          {
            "type": "paragraph",
            "text": "A guest’s private management link is not a public listing or Host access credential. Protect it and tell support promptly if it is exposed. Hosts and Drivers may use information received from one another only for the Reservation, a related legitimate claim or a lawful obligation, not unsolicited marketing or public disclosure."
          }
        ]
      },
      {
        "id": "E6",
        "title": "Service providers, legal disclosures and other countries",
        "blocks": [
          {
            "type": "paragraph",
            "text": "Providers currently used for core functions include Stripe for payments and connected-account services, Supabase for authentication and data services, Vercel for hosting, mapping services such as Google Maps and OpenStreetMap-based services, and Resend for transactional email. We disclose relevant information as needed for each function and use appropriate contractual or other safeguards. Some providers also have their own legal obligations and privacy terms."
          },
          {
            "type": "paragraph",
            "text": "When you choose an external directions link, the destination is shared with Waze, Google Maps or Apple Maps, as applicable. The selected provider may process additional information under its own privacy practices."
          },
          {
            "type": "paragraph",
            "text": "Pages may load Google Fonts or embedded YouTube content. Loading these resources connects your browser to Google and may disclose technical information such as your IP address and browser or device details. These services may use cookies or similar technologies under their own privacy practices."
          },
          {
            "type": "paragraph",
            "text": "We may disclose relevant information where required or permitted by law, including to tax authorities for applicable seller reporting, to Stripe or a card issuer for a payment dispute, or to lawful authorities responding to a valid request. We assess the request and limit disclosure as appropriate. A business transfer requires applicable privacy safeguards and notices."
          },
          {
            "type": "paragraph",
            "text": "Information may be processed in Canada or other countries where providers operate and may be accessible under those countries’ laws. We remain accountable for information transferred for processing to the extent required by law. Contact us for information about relevant service-provider practices and cross-border processing."
          }
        ]
      },
      {
        "id": "E7",
        "title": "Retention, safeguards and deletion",
        "blocks": [
          {
            "type": "paragraph",
            "text": "We retain information for the purposes for which it was collected and for applicable accounting, tax, safety, fraud-prevention, dispute and legal requirements. Guest records may need retention even though there is no user account. Deleting an account does not automatically erase a paid Reservation or information needed to handle a lawful claim."
          },
          {
            "type": "paragraph",
            "text": "We use reasonable administrative, technical and organizational safeguards appropriate to the information. No online system is risk-free. A booking record can reveal a vehicle’s intended location and a Host’s property address; unnecessary sharing or exposure of private access links can create privacy and safety risks. We will assess and respond to incidents and provide notices or reports where required."
          },
          {
            "type": "paragraph",
            "text": "When information is no longer reasonably needed, we securely delete or anonymize it, subject to legitimate backup and legal-retention limits. We will explain any applicable restriction when responding to a deletion request rather than promise that every record can be erased immediately."
          }
        ]
      },
      {
        "id": "E8",
        "title": "Access, choices and complaints",
        "blocks": [
          {
            "type": "paragraph",
            "text": "You may ask to access or correct your personal information, request deletion where available, withdraw consent subject to lawful limits, or raise a concern. We may verify identity using proportionate information before acting. We will respond within applicable legal time limits and explain any lawful refusal or permitted extension."
          },
          {
            "type": "paragraph",
            "text": "You can manage device location permissions and browser cookie controls. Restricting essential session technologies may prevent sign-in or guest booking management. Withdrawing information necessary for an active booking may affect our ability to provide it, but does not remove legal rights or allow unnecessary collection."
          },
          {
            "type": "paragraph",
            "text": "The booking and hosting service is intended for adults meeting A4. Tell us if you believe a child has supplied information improperly so we can assess and address it. Material privacy changes will be explained, and fresh consent sought where required. You may complain to the appropriate privacy regulator without first waiving any other right."
          }
        ]
      }
    ]
  }
]);
