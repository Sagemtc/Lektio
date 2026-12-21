use serde_json::{json, Value};

fn source_reference_schema(nullable: bool) -> Value {
    let type_val = if nullable {
        json!(["object", "null"])
    } else {
        json!("object")
    };
    json!({
        "type": type_val,
        "additionalProperties": false,
        "required": ["filename", "page", "section", "excerpt"],
        "properties": {
            "filename": { "type": "string" },
            "page": { "type": ["integer", "null"] },
            "section": { "type": ["string", "null"] },
            "excerpt": { "type": ["string", "null"] }
        }
    })
}

pub fn quiz_response_json_schema() -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["language", "insufficientMaterialNote", "questions"],
        "properties": {
            "language": { "type": "string" },
            "insufficientMaterialNote": { "type": ["string", "null"] },
            "questions": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                        "question",
                        "type",
                        "difficulty",
                        "cognitiveLevel",
                        "topic",
                        "options",
                        "correctAnswer",
                        "acceptableAlternatives",
                        "gradingCriteria",
                        "partialCreditGuidance",
                        "matchingPairs",
                        "orderingItems",
                        "explanation",
                        "misconceptionNote",
                        "hints",
                        "source"
                    ],
                    "properties": {
                        "question": { "type": "string" },
                        "type": {
                            "type": "string",
                            "enum": [
                                "single_choice",
                                "multiple_select",
                                "true_false",
                                "short_answer",
                                "fill_in_blank",
                                "matching",
                                "ordering"
                            ]
                        },
                        "difficulty": {
                            "type": "string",
                            "enum": ["easy", "medium", "hard"]
                        },
                        "cognitiveLevel": {
                            "type": "string",
                            "enum": ["factual", "conceptual", "application", "reasoning"]
                        },
                        "topic": { "type": "string" },
                        "options": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "correctAnswer": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "acceptableAlternatives": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "gradingCriteria": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "additionalProperties": false,
                                "required": ["concept", "weight", "required"],
                                "properties": {
                                    "concept": { "type": "string" },
                                    "weight": { "type": "number", "minimum": 0, "maximum": 1 },
                                    "required": { "type": "boolean" }
                                }
                            }
                        },
                        "partialCreditGuidance": { "type": "string" },
                        "matchingPairs": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "additionalProperties": false,
                                "required": ["left", "right"],
                                "properties": {
                                    "left": { "type": "string" },
                                    "right": { "type": "string" }
                                }
                            }
                        },
                        "orderingItems": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "explanation": { "type": "string" },
                        "misconceptionNote": { "type": "string" },
                        "hints": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "source": source_reference_schema(false)
                    }
                }
            }
        }
    })
}

pub fn short_answer_grading_json_schema() -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["status", "score", "feedback", "misconception", "criteriaResults"],
        "properties": {
            "status": {
                "type": "string",
                "enum": ["correct", "partial", "incorrect"]
            },
            "score": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
            },
            "feedback": { "type": "string" },
            "misconception": { "type": ["string", "null"] },
            "criteriaResults": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": ["concept", "met", "note"],
                    "properties": {
                        "concept": { "type": "string" },
                        "met": { "type": "boolean" },
                        "note": { "type": "string" }
                    }
                }
            }
        }
    })
}

pub fn study_guide_json_schema() -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["language", "executiveSummary", "sections", "quickGlossary"],
        "properties": {
            "language": { "type": "string" },
            "executiveSummary": { "type": "string" },
            "sections": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": ["heading", "keyPoints", "formulasOrRules", "commonPitfalls", "source"],
                    "properties": {
                        "heading": { "type": "string" },
                        "keyPoints": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "formulasOrRules": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "commonPitfalls": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "source": source_reference_schema(true)
                    }
                }
            },
            "quickGlossary": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": ["term", "definition"],
                    "properties": {
                        "term": { "type": "string" },
                        "definition": { "type": "string" }
                    }
                }
            }
        }
    })
}

pub fn socratic_tutor_json_schema() -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["reply", "followUpPrompts"],
        "properties": {
            "reply": { "type": "string" },
            "followUpPrompts": {
                "type": "array",
                "items": { "type": "string" }
            }
        }
    })
}

pub fn feynman_check_json_schema() -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": [
            "clarityScore",
            "verdict",
            "strengths",
            "missingOrInaccurate",
            "nextStepTip",
            "refinedExplanation"
        ],
        "properties": {
            "clarityScore": { "type": "integer", "minimum": 0, "maximum": 100 },
            "verdict": {
                "type": "string",
                "enum": ["mastered", "almost", "needs_work"]
            },
            "strengths": {
                "type": "array",
                "items": { "type": "string" }
            },
            "missingOrInaccurate": {
                "type": "array",
                "items": { "type": "string" }
            },
            "nextStepTip": { "type": "string" },
            "refinedExplanation": { "type": "string" }
        }
    })
}

pub fn flashcards_json_schema() -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["language", "cards"],
        "properties": {
            "language": { "type": "string" },
            "cards": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": ["topic", "front", "back", "source"],
                    "properties": {
                        "topic": { "type": "string" },
                        "front": { "type": "string" },
                        "back": { "type": "string" },
                        "source": source_reference_schema(true)
                    }
                }
            }
        }
    })
}
