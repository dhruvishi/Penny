// Sample Indian bills (fictional restaurants) so you can try Split It without a photo.
// Same text as scripts/fixtures/indian-bills — they run through the real receipt parser.
export const SAMPLE_BILLS: { name: string; emoji: string; text: string }[] = [
  {
    name: "Cafe brunch (GST + service)",
    emoji: "🥐",
    text: `CHAI & CHAOS CAFE
Bill No: 4471   Table: 7   Covers: 4
Truffle Fries          1  380.00   380.00
Pesto Pasta            1  520.00   520.00
Margherita Pizza       1  610.00   610.00
Iced Matcha            1  290.00   290.00
Cold Coffee            2  220.00   440.00
Sub Total                         2240.00
Service Charge @10%                224.00
CGST @2.5%                          61.60
SGST @2.5%                          61.60
Round Off                           -0.20
Grand Total                       2587.00`,
  },
  {
    name: "Bar night (VAT on drinks)",
    emoji: "🍻",
    text: `THE TIPSY TOUCAN
Peri Peri Fries        1   260.00   260.00
Chicken Tikka          1   420.00   420.00
Kingfisher Pint        3   250.00   750.00
LIIT                   1   550.00   550.00
Sub Total                          1980.00
Service Charge 7.5%                 148.50
CGST 2.5% (Food)                     17.00
SGST 2.5% (Food)                     17.00
VAT 20% (Liquor)                    260.00
Round Off                             0.50
Net Amount                         2423.00`,
  },
  {
    name: "Momo takeaway (packing + coupon)",
    emoji: "🥟",
    text: `MOMO MANIA - TAKEAWAY
2 x Veg Momos                360.00
1 x Chilli Garlic Noodles    240.00
1 x Hakka Noodles            220.00
Item Total                   820.00
Packing Charges               40.00
Discount (WELCOME20)        -164.00
CGST 2.5%                     17.40
SGST 2.5%                     17.40
Grand Total                  730.80
Round Off                      0.20
Net Payable                  731.00`,
  },
];
