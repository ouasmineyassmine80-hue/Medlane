// Local editorial summaries. Keys refer to the immutable product IDs in this release.
// Source links describe the ingredient or a named preparation. The supplied leaflet takes priority.
const info = new Map();
function group(ids, source, uses, check, pregnancy) {
  const url =
    typeof source === "number"
      ? "https://www.medicines.org.uk/emc/product/" + source + "/smpc"
      : "https://www.nhs.uk/medicines/" + source + "/";
  for (const id of ids) info.set(id, { uses, check, pregnancy, url });
}
const confirm =
  "Check this exact preparation with a pharmacist or midwife before use during pregnancy or breastfeeding.";
group(
  [1, 39],
  "paracetamol-for-adults",
  "Relief of pain or fever. Check the formulation on the pack.",
  "Never combine with another product containing paracetamol. Ask first if you have liver or kidney problems. An overdose needs urgent advice even if you feel well.",
  "The NHS generally recommends paracetamol as a first choice for pain in pregnancy. Confirm the particular pack with a pharmacist or midwife.",
);
group(
  [39],
  6492,
  "Soluble paracetamol for pain and fever.",
  "Do not combine paracetamol products. This soluble pack contains sodium. Check with a pharmacist if limiting salt. An overdose needs urgent advice even if you feel well.",
  confirm,
);
group(
  [2, 3, 4, 5, 6, 7, 11, 42, 75],
  "ibuprofen-for-adults",
  "An anti-inflammatory medicine for pain, inflammation or fever.",
  "Avoid after a reaction to ibuprofen or aspirin. Check first for stomach ulcers, kidney disease, asthma or blood thinners. Do not combine with other NSAIDs.",
  "Avoid ibuprofen in pregnancy unless a healthcare professional specifically advises it. Ask a pharmacist about breastfeeding.",
);
group(
  [8],
  "ibuprofen-for-adults",
  "Topical ibuprofen for local muscle or joint pain.",
  "Avoid broken skin and the eyes. Check first after any aspirin or ibuprofen reaction.",
  "Avoid ibuprofen during pregnancy unless advised by a healthcare professional. Ask before use while breastfeeding.",
);
group(
  [9, 10, 77, 78],
  "ibuprofen-for-children",
  "Children’s suspension for pain or fever. Check the exact age, weight and strength on the label.",
  "Avoid in dehydration. Do not give for chickenpox unless a doctor recommends it. Ask first about asthma, allergies and age limits.",
  "This is a children’s product. Do not use it as a substitute for advice about taking ibuprofen during pregnancy.",
);
group(
  [76],
  1943,
  "Children’s chewable ibuprofen for pain and fever. Use the age and weight limits on this pack.",
  "Avoid with peanut or soya allergy. Ask a pharmacist about dehydration, chickenpox or asthma.",
  "This is a children’s product. Ask a healthcare professional about ibuprofen in pregnancy.",
);
group(
  [12, 13],
  "fexofenadine",
  "An antihistamine for hay fever symptoms.",
  "Check first with kidney or heart problems. Do not combine antihistamines without advice.",
  "Ask a clinician before use. A different antihistamine may be preferred in pregnancy.",
);
group(
  [14],
  "fexofenadine",
  "An antihistamine for hives.",
  "Ask first if you have kidney or heart problems. Check the specific pack’s age limit.",
  confirm,
);
group(
  [15, 40],
  "loratadine",
  "An antihistamine for allergies such as hay fever.",
  "Ask before use if you have severe liver problems or are due for allergy testing.",
  "NHS guidance allows loratadine in pregnancy. Confirm the product with your pharmacist.",
);
group(
  [16, 17, 18, 71],
  "chlorphenamine-including-piriton",
  "A sedating antihistamine for allergy symptoms.",
  "May cause drowsiness. Avoid driving if affected. Check first if you have glaucoma or use sedating medicines. Syrup and tablet age limits differ.",
  confirm,
);
group(
  [19],
  "clotrimazole",
  "A skin cream for fungal infections such as athlete’s foot.",
  "External use only. Avoid the eyes and check that a fungal infection is the cause.",
  confirm,
);
group(
  [20],
  443,
  "An antifungal cream for fungal skin infections.",
  "Ask a pharmacist or doctor before use with warfarin. Avoid contact with eyes.",
  confirm,
);
group(
  [21, 22],
  "terbinafine",
  "A topical antifungal for conditions such as athlete’s foot.",
  "Avoid the face, broken skin and eyes. Check the age limits for this cream or spray.",
  confirm,
);
group(
  [23],
  "ketoconazole-cream-and-shampoo",
  "An antifungal shampoo for dandruff and certain scalp conditions.",
  "Avoid the eyes. Ask a pharmacist about scalp irritation or allergy to antifungals.",
  confirm,
);
group(
  [24, 25],
  9318,
  "Sodium cromoglicate drops for allergy-related itchy or watery eyes.",
  "Check lens restrictions for this bottle. Eye pain or changes to vision need prompt professional assessment.",
  confirm,
);
group(
  [26],
  "cinnarizine",
  "A medicine for motion sickness.",
  "Can cause drowsiness. Ask first if you have Parkinson’s disease. Do not drive when sleepy.",
  confirm,
);
group(
  [27, 28],
  "mebendazole",
  "Used to treat threadworms. A pharmacist can advise on household hygiene.",
  "Ask a clinician about children under two. Check other medicines, especially metronidazole.",
  "Speak to a clinician first, particularly early in pregnancy. Hygiene measures may be advised instead.",
);
group(
  [29, 30],
  "beclometasone-nasal-spray",
  "A steroid nasal spray for hay fever symptoms.",
  "Check first after nasal surgery or injury, with an infection or if taking other steroids. Check the age on the pack.",
  confirm,
);
group(
  [31, 32],
  "fluticasone-nasal-spray-and-drops",
  "A nasal steroid for allergy symptoms such as sneezing and congestion.",
  "Ask before use with other steroids, nasal infection, or recent nasal surgery. Check adult-only pack restrictions.",
  confirm,
);
for (const id of [33, 34])
  group(
    [id],
    id === 33 ? 8147 : 9356,
    "An expectorant to loosen mucus with a chesty cough.",
    "Not for children under 12. Ask a clinician about a persistent cough, asthma or breathing problems. Check other cold products for duplicate ingredients.",
    "Do not start during pregnancy or breastfeeding without specific professional advice.",
  );
group(
  [35, 36],
  1722,
  "A nasal decongestant for short-term relief of a blocked nose.",
  "Check first for high blood pressure, heart conditions, glaucoma or antidepressant use. Longer use can worsen congestion. Check the label duration.",
  "Avoid self-treatment with decongestants during pregnancy. Seek advice before use.",
);
group(
  [37],
  "simeticone",
  "For trapped wind or bloating.",
  "Check ingredients and ask about any thyroid treatment you take.",
  confirm,
);
group(
  [38],
  "benzydamine",
  "Local relief for a sore throat or mouth.",
  "Check first if you have asthma or have reacted to aspirin or other NSAIDs.",
  confirm,
);
group(
  [41],
  "cetirizine",
  "An antihistamine for allergy symptoms.",
  "Ask first about kidney disease or epilepsy. Avoid driving if sleepy.",
  confirm,
);
group(
  [72, 73, 74],
  "acrivastine",
  "An antihistamine for allergy symptoms.",
  "Check with a pharmacist about kidney disease and age restrictions. Do not drive if drowsy.",
  "Usually not recommended in pregnancy. Ask a clinician about alternatives.",
);
const care = [
  [[43, 54, 58, 59], "Cleansing facial skin. Avoid eyes and irritated areas."],
  [
    [44, 47, 48, 49, 51, 52],
    "Moisturising dry skin. Follow the label for the intended area.",
  ],
  [
    [45],
    "Underarm deodorant and antiperspirant. Avoid irritated or broken skin.",
  ],
  [[46], "Lubrication for shaving. Avoid eyes."],
  [[50, 53, 57, 60], "Washing the skin. Rinse off according to the label."],
  [
    [55],
    "A protective barrier for dry skin. Keep product and product-soaked fabrics away from flames.",
  ],
  [[56], "Washing the hair and scalp. Avoid contact with eyes."],
  [[61], "Facial toning after cleansing. Avoid the eyes."],
  [[62], "Gentle cleansing of baby skin. Use with adult supervision."],
  [
    [63],
    "External intimate cleansing only. Seek advice for persistent irritation.",
  ],
  [
    [64, 65, 68],
    "Cleaning between teeth. Do not force the product between tight spaces.",
  ],
  [
    [66, 67],
    "Daily tooth cleaning. Check the label for children and avoid swallowing.",
  ],
  [
    [69, 70],
    "Covering minor wounds. Seek care for deep, dirty, infected or heavily bleeding wounds.",
  ],
];
export function guidance(m) {
  const id = Number(m.id);
  const record = info.get(id);
  const use = care.find(([ids]) => ids.includes(id))?.[1];
  if (record && m.commerce_kind !== "care") return { ...record, medical: true };
  if (use && m.ingredient?.startsWith("Non-medicine:"))
    return {
      medical: false,
      uses: use,
      check:
        "Check the material and ingredient list for allergies. Stop if irritation develops.",
      pregnancy:
        "Check the ingredients on this pack. Ask a midwife or pharmacist if you are unsure about a particular ingredient.",
      url: m.product_source_url,
    };
  return null;
}
