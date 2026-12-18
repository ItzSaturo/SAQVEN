const collections = {
  Travel: [
    "Walk through the foothills to see the first light on the peaks.",
    "Follow the shoreline through quiet coves and sheltered woodland.",
    "Trace the ice-carved valley and look for waterfalls along the way.",
  ],
  Restaurant: [
    "A selection of small dishes to share around the table.",
    "A closer look at the flavours from the grill.",
    "Finish your meal with a dessert to share.",
  ],
  Portfolio: [
    "A study of rhythm and type across a series of printed pages.",
    "A visual language built from colour, lettering and simple shapes.",
    "An exploration of how motion guides a visitor through a screen.",
  ],
  Business: [
    "Start with your priorities and define what a useful result looks like.",
    "Compare options and choose a practical path forward.",
    "Bring the pieces together and review the finished work.",
  ],
};
function enrich(s, r) {
  let texts = collections[s.kind],
    names;
  if (/bakery|baker|pastry|bread/i.test(r)) {
    names = ["Fresh loaves", "Pastries", "Celebration cakes"];
    texts = [
      "Find a loaf for breakfast, sandwiches or the dinner table.",
      "Explore flaky layers, seasonal fillings and something sweet for coffee.",
      "Gather ideas for a cake to share on a special day.",
    ];
    Object.assign(s.home[0], {
      title: "Bread, butter & a little joy.",
      body:
        "Explore the bakes at " +
        s.header.title +
        ", from everyday loaves to celebration cakes.",
    });
    s.home[1].title = "From the oven";
  } else if (/photograph/i.test(r)) {
    names = ["Portraits", "Places", "Details"];
    texts = [
      "Faces in natural light, caught between expressions.",
      "A visual journal of streets, horizons and changing weather.",
      "A closer look at texture, colour and the details we walk past.",
    ];
    s.home[0].body =
      "Photography by " +
      s.header.title +
      ". A collection of people, places and quiet moments.";
  } else if (/gym|fitness/i.test(r)) {
    names = ["Strength", "Mobility", "Endurance"];
    texts = [
      "Explore movement with weights and resistance.",
      "Make space for flexibility and balance.",
      "Build a steady rhythm through cardio sessions.",
    ];
    s.home[0].title = "Move at your pace.";
    s.home[0].body = "Explore training options at " + s.header.title;
    s.home[1].title = "Training options";
  } else if (s.kind === "Business") {
    let subject = r.match(
      /(?:for (?:my |an? )?|^)([\w -]{2,45}?)(?: website| site| called| named|$)/i,
    )?.[1];
    if (subject && !/make|build|design|create|give me/i.test(subject))
      s.home[0].body =
        "Explore " +
        subject.trim() +
        " with " +
        s.header.title +
        ". See the process from first ideas to delivery.";
  }
  texts.forEach((text, i) => {
    for (let b of [s.home[i + 2], s.more[i + 1]]) {
      b.body = text;
      if (names) b.title = names[i];
    }
  });
  s.more[0].body =
    "Explore " + s.header.title + " · " + s.page.toLowerCase() + ".";
  s.more[4].body =
    "For questions about " +
    s.header.title +
    ", include the topic you’re interested in and how best to reach you.";
  const email = r.match(/[\w.+-]+@[\w.-]+\.[a-z]+/i)?.[0];
  if (email)
    Object.assign(s.more[4], { button: "Email us", link: "mailto:" + email });
}
function brandFrom(r) {
  const name =
    r.match(
      /(?:called|named|brand name(?: is)?|name is)\s+["“]?([\p{L}\d&'-]+(?: [A-Z][\w'-]+)*)/u,
    )?.[1] || r.match(/\bfor\s+([A-Z][\w&'-]*(?: [A-Z][\w'-]*)*)/)?.[1];
  return name || "";
}
