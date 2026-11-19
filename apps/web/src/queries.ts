// One plain sentence per named query, for the Cypher fold. The query files' own comments are
// written for developers (with plan references), so the UI says what each query finds instead.
export const QUERY_NOTES: Record<string, string> = {
  reach:
    "Every skill that reaches one of the job's requirements: the skill itself, an alias, an IMPLIES chain of one or two hops, or a RELATED_TO neighbour, which is a near miss.",
  recall_vector:
    "The builders whose profile text sits nearest the job's text, by the vector index alone.",
  recall_skills: "Every builder holding a skill that reaches a must-have, with their levels.",
  profile: "The builder's whole profile as the graph holds it, with the source of every fact.",
};
