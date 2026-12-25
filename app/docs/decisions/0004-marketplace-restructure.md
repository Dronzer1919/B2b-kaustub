# 0004: Marketplace restructure

- The side menu is replaced by a marketplace header (search, delivery country, account) and footer.
  Small screens keep bottom tabs: Home, Products, Messages, Cart, Account.
- The new screens use native form controls with shared styles, not Ionic form components.
- Seed data is split into `contract/mock/*.json`; the contract is version 0.2.0.
- Orders are one per supplier and have a lifecycle. RFQs hold several quotes.
- Payment is simulated. No card or bank details are collected.
- Product photos are openly licensed files stored in the project, not hotlinks.
- The bundle budget decision (0001) is still open.
