import {
  collectFormulaVariables,
  evaluateFormulaAst,
  parseFormula,
  FormulaError,
} from "@matko/course/formula-dsl";
import type {
  CourseExerciseVariable,
  SharedNumericTestExerciseDefinition,
} from "@matko/course/course-package";
import type { Locale } from "@/lib/i18n";

import type {
  CheckMessage,
  NumericSolutionSpace,
  NumericTestExercise,
  PromptVariable,
  SolutionValidationResult,
  VariableConstraint,
  VariableConstraintType,
} from "@/components/test-editor-prototype-types";
import { filterValidLocaleEntries } from "@/components/exercise-kinds/types";
import {
  findInvalidPlaceholders,
  findPlaceholderFormulas,
  findTemplateVariables,
} from "@matko/course/template-variables";
import { earlierSolutionName, solveInOrder } from "@matko/course/exercise-kinds/numeric";

function createId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

function createExerciseLocaleMap(locales: Locale[]) {
  return Object.fromEntries(
    locales.map((locale) => [
      locale,
      {
        answerPlaceholder: "",
        hint: "",
        prompt: "",
      },
    ]),
  );
}

function createDefaultConstraints(): VariableConstraint[] {
  return [
    {
      id: createId("constraint"),
      type: "min-value",
      value: 5,
    },
    {
      id: createId("constraint"),
      type: "max-value",
      value: 100,
    },
  ];
}

export function createExercise(locales: Locale[]): NumericTestExercise {
  return {
    kind: "numeric",
    id: createId("ex"),
    locales: createExerciseLocaleMap(locales),
    moreSolutions: [],
    solution: "",
    solutionSpace: "sm",
    tagIds: [],
    variables: [],
  };
}

// The shared/on-disk `space` field also allows an arbitrary line-count
// `number` (used nowhere in the UI today), which the draft editor's `Select`
// has no representation for — fall back to "sm" rather than crash on it.
function normalizeSolutionSpace(space: unknown): NumericSolutionSpace {
  return space === "sm" || space === "md" || space === "lg" || space === "xl" ? space : "sm";
}

export function extractPromptVariables(prompt: string) {
  return findTemplateVariables(prompt);
}

export function syncExercisePrompt(
  exercise: NumericTestExercise,
  locale: Locale,
  prompt: string,
): NumericTestExercise {
  const detectedVariableNames = extractPromptVariables(prompt);
  const existingNames = new Set(exercise.variables.map((variable) => variable.name));
  const nextVariables = [...exercise.variables];

  for (const variableName of detectedVariableNames) {
    if (!existingNames.has(variableName)) {
      nextVariables.push({
        constraints: createDefaultConstraints(),
        id: createId("var"),
        name: variableName,
      });
    }
  }

  return {
    ...exercise,
    locales: {
      ...exercise.locales,
      [locale]: {
        ...(exercise.locales[locale] ?? {
          answerPlaceholder: "",
          hint: "",
          prompt: "",
        }),
        prompt,
      },
    },
    variables: nextVariables,
  };
}

export function addConstraintToVariable(
  exercise: NumericTestExercise,
  variableId: string,
  type: VariableConstraintType,
  value: number | null,
): NumericTestExercise {
  return {
    ...exercise,
    variables: exercise.variables.map((variable) =>
      variable.id === variableId
        ? {
            ...variable,
            constraints: [
              ...variable.constraints,
              {
                id: createId("constraint"),
                type,
                value,
              },
            ],
          }
        : variable,
    ),
  };
}

export function removeConstraintFromVariable(
  exercise: NumericTestExercise,
  variableId: string,
  constraintId: string,
): NumericTestExercise {
  return {
    ...exercise,
    variables: exercise.variables.map((variable) =>
      variable.id === variableId
        ? {
            ...variable,
            constraints: variable.constraints.filter(
              (constraint) => constraint.id !== constraintId,
            ),
          }
        : variable,
    ),
  };
}

export function removeVariableFromExercise(
  exercise: NumericTestExercise,
  variableId: string,
): NumericTestExercise {
  return {
    ...exercise,
    variables: exercise.variables.filter((variable) => variable.id !== variableId),
  };
}

type VariableBounds = {
  max: number;
  min: number;
  parity?: "even" | "odd";
};

export function resolveVariableBounds(variable: PromptVariable): VariableBounds {
  const minValueConstraints = variable.constraints.filter(
    (constraint) => constraint.type === "min-value" && constraint.value !== null,
  );
  const maxValueConstraints = variable.constraints.filter(
    (constraint) => constraint.type === "max-value" && constraint.value !== null,
  );
  const hasEvenConstraint = variable.constraints.some(
    (constraint) => constraint.type === "even-number",
  );
  const hasOddConstraint = variable.constraints.some(
    (constraint) => constraint.type === "odd-number",
  );

  if (hasEvenConstraint && hasOddConstraint) {
    throw new FormulaError(`Variable "${variable.name}" cannot be both even and odd`, "exerciseCheck.numeric.evenAndOdd", {
      name: variable.name,
    });
  }

  const minValue = minValueConstraints.reduce(
    (currentMin, constraint) => Math.max(currentMin, constraint.value ?? currentMin),
    Number.NEGATIVE_INFINITY,
  );
  const maxValue = maxValueConstraints.reduce(
    (currentMax, constraint) => Math.min(currentMax, constraint.value ?? currentMax),
    Number.POSITIVE_INFINITY,
  );

  const resolvedMin = Number.isFinite(minValue) ? minValue : 0;
  const resolvedMax = Number.isFinite(maxValue) ? maxValue : 100;

  if (resolvedMin > resolvedMax) {
    throw new FormulaError(
      `Variable "${variable.name}" has impossible bounds (${resolvedMin} > ${resolvedMax})`,
      "exerciseCheck.numeric.impossibleBounds",
      { max: resolvedMax, min: resolvedMin, name: variable.name },
    );
  }

  return {
    max: resolvedMax,
    min: resolvedMin,
    ...(hasEvenConstraint ? { parity: "even" as const } : {}),
    ...(hasOddConstraint ? { parity: "odd" as const } : {}),
  };
}

function resolveSampleValue(variable: PromptVariable): number {
  const { max, min, parity } = resolveVariableBounds(variable);

  for (let candidate = min; candidate <= max; candidate += 1) {
    if (parity === "even" && candidate % 2 !== 0) {
      continue;
    }

    if (parity === "odd" && candidate % 2 === 0) {
      continue;
    }

    return candidate;
  }

  throw new FormulaError(`Variable "${variable.name}" has no valid values`, "exerciseCheck.numeric.noValidValues", {
    name: variable.name,
  });
}

export function validate(exercise: NumericTestExercise, locale: Locale): SolutionValidationResult {
  const promptProblem = checkPromptPlaceholders(exercise, locale);
  if (promptProblem) return { message: promptProblem, status: "error" };
  return validateFormula(exercise, locale, exercise.solution);
}

// The prompt's `{{…}}`: each must be a variable or a formula over variables
// (SLJ-233), and calculable with a sample value for each variable, so the
// student never sees one as written. Null when they all are.
export function checkPromptPlaceholders(exercise: NumericTestExercise, locale: Locale): CheckMessage | null {
  const prompt = exercise.locales[locale]?.prompt ?? "";
  const [invalid] = findInvalidPlaceholders(prompt);
  if (invalid) return { key: "exerciseCheck.numeric.badPlaceholder", values: { example: "{{a * 100}}", placeholder: invalid } };

  try {
    const samples = Object.fromEntries(
      exercise.variables.map((variable) => [variable.name, resolveSampleValue(variable)]),
    );
    for (const formula of findPlaceholderFormulas(prompt)) evaluateFormulaAst(formula, samples);
  } catch (error) {
    if (error instanceof FormulaError) return { key: error.key, values: error.values };
    return { key: "exerciseCheck.formula.invalid" };
  }

  return null;
}

// One solution's formula, checked against the exercise's variables with a
// sample value for each (every solution, SLJ-139).
export function validateFormula(
  exercise: NumericTestExercise,
  locale: Locale,
  formula: string,
  // Which solution this is (0: the first): a later one can use the earlier
  // ones' results as solution1, solution2… (SLJ-139).
  solutionIndex = 0,
): SolutionValidationResult {
  const prompt = exercise.locales[locale]?.prompt ?? "";
  const usedPromptVariableNames = new Set(extractPromptVariables(prompt));
  const solution = formula.trim();

  if (!solution) {
    return { status: "idle" };
  }

  try {
    const formulaAst = parseFormula(solution);
    const referencedVariables = [...new Set(collectFormulaVariables(formulaAst))];
    const declaredVariables = new Map(
      exercise.variables.map((variable) => [variable.name, variable]),
    );
    const earlierNames = new Set(
      Array.from({ length: solutionIndex }, (_, index) => earlierSolutionName(index)),
    );
    const unknownVariables = referencedVariables.filter(
      (variableName) => !declaredVariables.has(variableName) && !earlierNames.has(variableName),
    );

    if (unknownVariables.length > 0) {
      return {
        message: { key: "exerciseCheck.formula.unknownVariable", values: { name: unknownVariables[0] } },
        status: "error",
      };
    }

    // Every variable's sample, then the earlier solutions' results from them.
    const allSamples = Object.fromEntries(
      exercise.variables.map((variable) => [variable.name, resolveSampleValue(variable)]),
    );
    const formulas = [exercise.solution, ...exercise.moreSolutions.map((entry) => entry.formula)];
    const earlierValues =
      solutionIndex > 0
        ? solveInOrder(
            formulas.slice(0, solutionIndex).map((earlier) => ({ formula: earlier, precision: DEFAULT_SOLUTION_PRECISION })),
            allSamples,
          )
        : [];
    const earlierSamples = Object.fromEntries(
      earlierValues.map((value, index) => [earlierSolutionName(index), value]),
    );
    const sampleVariables = Object.fromEntries(
      referencedVariables.map((variableName) => [
        variableName,
        variableName in allSamples ? allSamples[variableName] : earlierSamples[variableName],
      ]),
    );
    const sampleResult = evaluateFormulaAst(formulaAst, sampleVariables);
    const promptUnusedVariables = referencedVariables.filter(
      (variableName) => !usedPromptVariableNames.has(variableName) && !earlierNames.has(variableName),
    );

    if (promptUnusedVariables.length > 0) {
      return {
        message: { key: "exerciseCheck.numeric.unusedInPrompt", values: { name: promptUnusedVariables[0] } },
        sampleResult,
        sampleVariables,
        status: "warning",
      };
    }

    return {
      message: { key: "exerciseCheck.numeric.result", values: { result: sampleResult } },
      sampleResult,
      sampleVariables,
      status: "valid",
    };
  } catch (error) {
    return {
      // Anything that isn't a FormulaError is a bug, not the teacher's mistake.
      message:
        error instanceof FormulaError
          ? { key: error.key, values: error.values }
          : { key: "exerciseCheck.formula.invalid" },
      status: "error",
    };
  }
}

export function formatSampleVariables(sampleVariables: Record<string, number>) {
  const entries = Object.entries(sampleVariables);

  if (entries.length === 0) {
    return "";
  }

  return entries.map(([name, value]) => `${name} = ${value}`).join(", ");
}

export function toCourseExerciseVariable(variable: PromptVariable): CourseExerciseVariable {
  const { max, min, parity } = resolveVariableBounds(variable);

  return {
    max,
    min,
    ...(parity ? { parity } : {}),
    type: "integer",
  };
}

export function fromCourseExerciseVariable(
  name: string,
  definition: CourseExerciseVariable,
): PromptVariable {
  const constraints: VariableConstraint[] = [
    { id: createId("constraint"), type: "min-value", value: definition.min },
    { id: createId("constraint"), type: "max-value", value: definition.max },
  ];

  if (definition.parity === "even") {
    constraints.push({ id: createId("constraint"), type: "even-number", value: null });
  }

  if (definition.parity === "odd") {
    constraints.push({ id: createId("constraint"), type: "odd-number", value: null });
  }

  return {
    constraints,
    id: createId("var"),
    name,
  };
}

const DEFAULT_SOLUTION_PRECISION = 2;

export function toShared(exercise: NumericTestExercise): SharedNumericTestExerciseDefinition {
  const solutionCount = 1 + exercise.moreSolutions.length;
  // Labels only with several solutions, one per solution, trimmed.
  const locales = Object.fromEntries(
    Object.entries(filterValidLocaleEntries(exercise.locales)).map(([locale, content]) => {
      const { solutionLabels, ...rest } = content as typeof content & { solutionLabels?: string[] };
      return [
        locale,
        solutionCount > 1
          ? { ...rest, solutionLabels: Array.from({ length: solutionCount }, (_, i) => (solutionLabels?.[i] ?? "").trim()) }
          : rest,
      ];
    }),
  ) as SharedNumericTestExerciseDefinition["locales"];

  return {
    kind: "numeric",
    locales,
    ...(exercise.moreSolutions.length > 0
      ? {
          moreSolutions: exercise.moreSolutions.map((solution) => ({
            formula: solution.formula,
            precision: DEFAULT_SOLUTION_PRECISION,
          })),
        }
      : {}),
    solution: {
      formula: exercise.solution,
      precision: DEFAULT_SOLUTION_PRECISION,
      space: exercise.solutionSpace,
    },
    tags: exercise.tagIds,
    variables: Object.fromEntries(
      exercise.variables.map((variable) => [variable.name, toCourseExerciseVariable(variable)]),
    ),
  };
}

export function fromShared(definition: SharedNumericTestExerciseDefinition): NumericTestExercise {
  return {
    kind: "numeric",
    id: createId("ex"),
    locales: Object.fromEntries(
      Object.entries(definition.locales).map(([locale, content]) => [
        locale,
        {
          answerPlaceholder: content?.answerPlaceholder ?? "",
          hint: content?.hint ?? "",
          prompt: content?.prompt ?? "",
          ...(content?.solutionLabels ? { solutionLabels: content.solutionLabels } : {}),
        },
      ]),
    ),
    moreSolutions: (definition.moreSolutions ?? []).map((solution) => ({
      formula: solution.formula,
      id: createId("solution"),
    })),
    solution: definition.solution.formula,
    solutionSpace: normalizeSolutionSpace(definition.solution.space),
    tagIds: definition.tags,
    variables: Object.entries(definition.variables).map(([name, variableDefinition]) =>
      fromCourseExerciseVariable(name, variableDefinition),
    ),
  };
}
