// import { vehicleDetailsExtractionSchema } from "@/app/lib/vehicle-extraction";
// import { NextResponse } from "next/server";
// import OpenAI from "openai";
// import { zodTextFormat } from "openai/helpers/zod";

// const apiKey = process.env.OPENAI_API_KEY;

// if (!apiKey) {
//   throw new Error("OPENAI_API_KEY is not configured");
// }

// const client = new OpenAI({ apiKey });

// const vehicleExtractionDetails = `Read this vehicle document.

// Extract only vehicle-related details that are
// clearly visible, such as make, model, registration
// number, engine capacity, maximum power and year of manufacture.

// Do not extract names, addresses or other personal
// information. Do not guess missing or uncertain values.
// Return null for missing or uncertain values.`;

// export async function POST(request: Request) {
//   try {
//     const formData = await request.formData(); //receives the uploaded file
//     const file = formData.get("file");

//     if (!(file instanceof File)) {
//       //checks whether file is a File object
//       return NextResponse.json(
//         { error: "Please upload a PDF file." },
//         { status: 400 },
//       );
//     }

//     if (file.type !== "application/pdf") {
//       return NextResponse.json(
//         { error: "Only PDF files are allowed." },
//         { status: 400 },
//       );
//     }

//     if (file.size > 5 * 1024 * 1024) {
//       //check if size within the limit
//       return NextResponse.json(
//         { error: "PDF must be 5 MB or smaller." },
//         { status: 400 },
//       );
//     }

//     const bytes = await file.arrayBuffer(); // reads the pdf's binary data
//     const base64 = Buffer.from(bytes).toString("base64"); //Converts the binary data into Base64 text
//     const pdf = `data:${file.type};base64,${base64}`; //Creates a PDF data URL.

//     const response = await client.responses.parse({
//       model: "gpt-6-luna",
//       store: false, // requests that the API response not be stored for later retrieval.
//       input: [
//         {
//           role: "user",
//           content: [
//             {
//               type: "input_text", // input tells the model what to extract
//               text: vehicleExtractionDetails,
//             },
//             {
//               type: "input_file", // tells the API that this input is a file
//               filename: file.name,    //provides the name of the uploaded file
//               file_data: pdf,            //passes the pdf data to the API.
//             },
//           ],
//         },
//       ],
//       text: {
//         format: zodTextFormat(
//           vehicleDetailsExtractionSchema,
//           "vehicle_extraction",
//         ),
//       },
//     });
//     if (!response.output_parsed) {
//       return NextResponse.json(
//         { error: "Could not extract vehicle details." },
//         { status: 422 },
//       );
//     }

//     return NextResponse.json({
//       result: response.output_parsed,
//     });
//   } catch (error) {
//     console.error("PDF processing failed:", error);

//     return NextResponse.json(
//       { error: "PDF processing failed." },
//       { status: 500 },
//     );
//   }
// }

import { NextResponse } from "next/server";
import LandingAIADE from "landingai-ade";
import { vehicleDetailsExtractionSchema } from "@/app/lib/vehicle-extraction";

const client = new LandingAIADE();      //creates an instance of the LandingAI SDK

// Schema tells LandingAI which vehicle details to extract.
const vehicleExtractionSchema = {
  type: "object",     //tells LandingAI that the expected result should be a JSON object
  properties: {          //defines the fields that your extracted object should contain.
    make: {
      type: ["string", "null"],  //It can contain either string or null
      description: "Vehicle manufacturer or make.",   //meaning of the field to the extraction model.
    },
    model: {
      type: ["string", "null"],
      description: "Vehicle model.",
    },
    registrationNumber: {
      type: ["string", "null"],
      description: "Vehicle registration number.",
    },
    engineCapacityCc: {
      type: ["integer", "null"],    //engine capacity is a numeric value
      description: "Engine capacity in cubic centimetres (CC).",
    },
    yearOfManufacture: {
      type: ["integer", "null"],
      description: "Year the vehicle was manufactured.",
    },
    maxPowerOutput: {
      type: ["integer", "null"],
      description: "Maximum engine power output.",
    },
  },
  required: [            //All six properties must be present in the returned object  (it can be null but not be absent)
    "make",
    "model",
    "registrationNumber",
    "engineCapacityCc",
    "yearOfManufacture",
    "maxPowerOutput",
  ],
  additionalProperties: false,  //tells the extraction schema not to include additional properties outside the defined fields.
};

export async function POST(request: Request) {
  try {
    // 1. Receive uploaded PDF
    const formData = await request.formData();      // frontend sends the PDF using FormData.
    // formData is a browser-provided Js object used to send form fields and files to a server. FormData contains 2 fields -: file, documentType
    const file = formData.get("file");

    if (!(file instanceof File)) {    // instanceof js operator used to check whether an object belong to a particular class.
      return NextResponse.json(
        { error: "Please upload a PDF file." },
        { status: 400 },
      );
    }

    // 2. Validate PDF
    // if (file.type !== "application/pdf") {
    //   return NextResponse.json(
    //     { error: "Only PDF files are allowed." },
    //     { status: 400 },
    //   );
    // }

    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "PDF must be between 1 byte and 5 MB." },
        { status: 400 },
      );
    }

    // 3. Parse PDF using LandingAI
    //returns the information about the submitted job. => parseJob.job_id is used to retrieve the result.
    const parseJob = await client.v2.parseJobs.create({   //v2 => represents the version 2 API functionality exposed by the SDK.  parseJobs => access the parse functionality of the LandingAI.  create() => submits a new parsing job to LandingAI
      document: file,    //actual PDF file received from the frontend.(pass it to LandingAI) 
      service_tier: "standard",    //how the API request should be processed.
    });

    // 4. Wait until parsing completes
    // contains the completed job response, including its result.
    const parsed = await client.v2.parseJobs.wait(parseJob.job_id, {    //waits for the submitted job to reach a terminal state.    parseJob.job_id=> tells the LandingAI which job you want to wait for.
      timeout: 600000,    //maximum waiting duration configured for the operation.
      raiseOnFailure: true,  //raise an error when the job fails instead of returning a failed job result. The error will be handled by the outer catch block
    });

    // 5. Get parsed Markdown
    const parseResult = parsed.result as LandingAIADE.V2ParseResponse | null;     //TypeScript to understand the expected structure of the parse result.

    const markdown = parseResult?.markdown; 

    if (!markdown) {
      return NextResponse.json(
        { error: "Could not parse the PDF document." },
        { status: 422 },
      );
    }

    //parse converted PDF to Markdown

    // 6. Extract vehicle details using LandingAI
    //contains the extraction job information including extractJob.job_id
    const extractJob = await client.v2.extractJobs.create({     // to extract as structured js object. extractJobs => accessing LandingAI 's extraction functionality.
      markdown,    //passing the parsed Markdown to extraction service
      schema: vehicleExtractionSchema,
      service_tier: "standard",
    });

    // 7. Wait until extraction completes
    const extracted = await client.v2.extractJobs.wait(extractJob.job_id, {
      timeout: 600000,
      raiseOnFailure: true,
    });
    const extractResult =
      extracted.result as LandingAIADE.V2ExtractResult | null;

      //It contains the structured vehicle information generated by LandingAI.
    const extraction = extractResult?.extraction;

    if (!extraction) {
      return NextResponse.json(
        { error: "Could not extract vehicle details." },
        { status: 422 },
      );
    }

    // 8. Validate extracted data using Zod
    const result = vehicleDetailsExtractionSchema.safeParse(extraction);

    if (!result.success) {
      console.error("Invalid extraction:", result.error);

      return NextResponse.json(
        { error: "Extracted data does not match the expected format." },
        { status: 422 },
      );
    }

    // 9. Return extracted vehicle details
    return NextResponse.json({
      success: true,
      result: result.data,
    });
  } catch (error) {
    console.error("PDF processing failed:", error);

    return NextResponse.json(
      { error: "PDF processing failed." },
      { status: 500 },
    );
  }
}
