const express = require("express");
const app = express();
const path = require("path");
const fs = require("fs");
const { Parser } = require("json2csv");

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));

// Redirect root to home page
app.get("/", (req, res) => {
  res.redirect("/home");
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

let data = JSON.parse(
  fs.readFileSync(path.join(__dirname, "data", "data.json"), "utf8")
);

// Home page route
app.get("/home", (req, res) => {
  let completedCount = 0,
    completedLength = 0;
  let ongoingCount = 0,
    ongoingLength = 0;
  let dueCount = 0,
    dueLength = 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0); // Normalize to start of day
  data.forEach((item) => {
    const status = item.status ? item.status.toLowerCase() : "";
    const nextDate = item["next maintenance date"]
      ? new Date(item["next maintenance date"])
      : null;
    const length = parseFloat(item["Line Length (km)"]) || 0;
    if (nextDate) nextDate.setHours(0, 0, 0, 0); // Normalize date
    if (status === "completed") {
      completedCount++;
      completedLength += length;
    } else if (
      status === "pending maintenance" ||
      status === "ongoing" ||
      status === "in progress"
    ) {
      if (nextDate && nextDate > today) {
        ongoingCount++;
        ongoingLength += length;
      } else if (nextDate && nextDate <= today) {
        dueCount++;
        dueLength += length;
      }
    } else if (nextDate && nextDate <= today) {
      dueCount++;
      dueLength += length;
    }
  });
  res.render("home", {
    completedCount,
    completedLength: completedLength.toFixed(2),
    ongoingCount,
    ongoingLength: ongoingLength.toFixed(2),
    dueCount,
    dueLength: dueLength.toFixed(2),
  });
});

// Report route
app.get("/report", (req, res) => {
  const voltageFilter = req.query.voltage || "all";
  const cycleFilter = req.query.cycle || "all";
  const rangeStartDate = req.query.rangeStartDate || "";
  const rangeEndDate = req.query.rangeEndDate || "";
  const dateField = req.query.dateField || "all";
  const filterApplied = req.query.filterApplied || "";
  const serialNumber = req.query.serialNumber || "";
  const mapSectionId = req.query.mapSectionId || "";

  let filteredData = [...data];

  // Log input parameters for debugging
  console.log("Query Parameters:", {
    voltageFilter,
    cycleFilter,
    rangeStartDate,
    rangeEndDate,
    dateField,
    filterApplied,
    serialNumber,
    mapSectionId,
  });

  if (serialNumber) {
    filteredData = filteredData.filter((item) =>
      item.serial_number.toLowerCase().includes(serialNumber.toLowerCase())
    );
  }

  if (mapSectionId) {
    filteredData = filteredData.filter((item) =>
      item.map_section_id.some((id) =>
        id.toLowerCase().includes(mapSectionId.toLowerCase())
      )
    );
  }

  if (voltageFilter !== "all") {
    filteredData = filteredData.filter(
      (item) => item.voltage && item.voltage === voltageFilter
    );
  }

  if (cycleFilter !== "all") {
    filteredData = filteredData.filter(
      (item) => item.Cycle && String(item.Cycle) === String(cycleFilter)
    );
  }

  if (rangeStartDate && rangeEndDate) {
    const start = new Date(rangeStartDate);
    const end = new Date(rangeEndDate);
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    if (dateField && dateField !== "all") {
      let fieldMap = {
        starting_date: "starting_date",
        next_maintenance_date: "next maintenance date",
      };
      let field = fieldMap[dateField];
      if (field) {
        filteredData = filteredData.filter((item) => {
          let value = item[field];
          if (!value) return false;
          let d = new Date(value);
          if (isNaN(d.getTime())) return false;
          d.setHours(0, 0, 0, 0);
          return d >= start && d <= end;
        });
      }
    } else if (dateField === "all") {
      let fields = ["starting_date", "next maintenance date"];
      filteredData = filteredData.filter((item) => {
        return fields.some((field) => {
          let value = item[field];
          if (!value) return false;
          let d = new Date(value);
          if (isNaN(d.getTime())) return false;
          d.setHours(0, 0, 0, 0);
          return d >= start && d <= end;
        });
      });
    }
  }

  if (filterApplied === "pending-maintenance") {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    filteredData = filteredData.filter((item) => {
      const nextDate = item["next maintenance date"]
        ? new Date(item["next maintenance date"])
        : null;
      if (!nextDate || isNaN(nextDate.getTime())) return false;
      nextDate.setHours(0, 0, 0, 0);
      return nextDate <= today;
    });
  }

  // Log filtered data count for debugging
  console.log("Filtered Data Count:", filteredData.length);

  const requiredFields = [
    "Main line Section",
    "SINs in the section",
    "Line Length (km)",
    "Cycle",
    "voltage",
    "next maintenance date",
    "status",
    "serial_number",
    "starting_date",
    "complete_date",
    "map_section_id",
    "accumulated length",
  ];

  const filteredDataFinal = filteredData.map((item) => {
    const result = {};
    requiredFields.forEach((field) => {
      if (field === "Cycle" && item.Cycle !== undefined) {
        result[field] = item.Cycle;
      } else {
        result[field] = item[field];
      }
    });
    return result;
  });

  res.render("index", {
    data: filteredDataFinal,
    voltageFilter,
    cycleFilter,
    rangeStartDate,
    rangeEndDate,
    dateField,
    filterApplied,
    serialNumber,
    mapSectionId,
  });
});

// Download ALL data as CSV
app.get("/download-all-csv", (req, res) => {
  const requiredFields = [
    "Main line Section",
    "SINs in the section",
    "Line Length (km)",
    "Cycle",
    "voltage",
    "next maintenance date",
    "status",
    "serial_number",
    "starting_date",
    "complete_date",
    "map_section_id",
    "accumulated length",
  ];

  const exportData = data.map((item) => {
    const result = {};
    requiredFields.forEach((field) => {
      if (field === "Cycle" && item.Cycle !== undefined) {
        result[field] = item.Cycle;
      } else if (field === "map_section_id" && Array.isArray(item[field])) {
        result[field] = item[field].join(", ");
      } else {
        result[field] = item[field];
      }
    });
    return result;
  });

  try {
    const parser = new Parser({ fields: requiredFields });
    const csv = parser.parse(exportData);
    res.header("Content-Type", "text/csv");
    res.attachment("all_maintenance_data.csv");
    res.send(csv);
  } catch (err) {
    res.status(500).send("Error generating CSV");
  }
});

// Manage Records route
app.get("/manage", (req, res) => {
  const serialNumber = req.query.serialNumber || "";
  const mapSectionId = req.query.mapSectionId || "";
  let records = data;
  if (serialNumber) {
    records = records.filter((item) =>
      item.serial_number.toLowerCase().includes(serialNumber.toLowerCase())
    );
  }
  if (mapSectionId) {
    records = records.filter(
      (item) =>
        item.map_section_id &&
        item.map_section_id.some((id) =>
          id.toLowerCase().includes(mapSectionId.toLowerCase())
        )
    );
  }
  res.render("manage_records", { records });
});

// Add Record
app.post("/add", (req, res) => {
  const newRecord = {
    "Main line Section": req.body.mainLineSection,
    "SINs in the section": req.body.sins,
    "Line Length (km)": parseFloat(req.body.lineLength),
    Cycle: parseInt(req.body.cycle),
    voltage: req.body.voltage,
    "last interruption date": req.body.lastInterruptionDate + "T00:00:00.000Z",
    "next maintenance date": req.body.nextMaintenanceDate + "T00:00:00.000Z",
    status: req.body.status,
    serial_number: req.body.serialNumber,
    starting_date: req.body.startingDate + "T00:00:00.000Z",
    complete_date: req.body.completeDate
      ? req.body.completeDate + "T00:00:00.000Z"
      : null,
    map_section_id: req.body.mapSectionId.split(",").map((id) => id.trim()),
    "accumulated length": parseFloat(req.body.accumulatedLength),
  };
  data.push(newRecord);
  fs.writeFileSync(
    path.join(__dirname, "data", "data.json"),
    JSON.stringify(data, null, 2)
  );
  res.redirect("/manage?success=add");
});

// Update Record - renders the update form
app.post("/update", (req, res) => {
  const serialNumber = req.body.serialNumber;
  res.render("update_record", {
    record: data.find((item) => item.serial_number === serialNumber),
  });
});

// Update Record - handles form submission
app.post("/updateRecord", (req, res) => {
  const serialNumber = req.body.serialNumber;
  const updatedRecord = {
    "Main line Section": req.body.mainLineSection,
    "SINs in the section": req.body.sins,
    "Line Length (km)": parseFloat(req.body.lineLength),
    Cycle: parseInt(req.body.cycle),
    voltage: req.body.voltage,
    "last interruption date": req.body.lastInterruptionDate + "T00:00:00.000Z",
    "next maintenance date": req.body.nextMaintenanceDate + "T00:00:00.000Z",
    status: req.body.status,
    serial_number: req.body.serialNumber,
    starting_date: req.body.startingDate + "T00:00:00.000Z",
    complete_date: req.body.completeDate
      ? req.body.completeDate + "T00:00:00.000Z"
      : null,
    map_section_id: req.body.mapSectionId.split(",").map((id) => id.trim()),
    "accumulated length": parseFloat(req.body.accumulatedLength),
  };

  data = data.map((item) => {
    if (item.serial_number === serialNumber) {
      return updatedRecord;
    }
    return item;
  });

  fs.writeFileSync(
    path.join(__dirname, "data", "data.json"),
    JSON.stringify(data, null, 2)
  );

  res.redirect("/manage?success=update");
});

// Delete Record
app.post("/delete", (req, res) => {
  const serialNumber = req.body.serialNumber;
  data = data.filter((item) => item.serial_number !== serialNumber);
  fs.writeFileSync(
    path.join(__dirname, "data", "data.json"),
    JSON.stringify(data, null, 2)
  );
  res.redirect("/manage");
});

// Download CSV route
app.get("/download-csv", (req, res) => {
  const voltageFilter = req.query.voltage || "all";
  const cycleFilter = req.query.cycle || "all";
  const rangeStartDate = req.query.rangeStartDate || "";
  const rangeEndDate = req.query.rangeEndDate || "";
  const dateField = req.query.dateField || "all";
  const filterApplied = req.query.filterApplied || "";
  const serialNumber = req.query.serialNumber || "";
  const mapSectionId = req.query.mapSectionId || "";

  let filteredData = [...data];

  if (serialNumber) {
    filteredData = filteredData.filter((item) =>
      item.serial_number.toLowerCase().includes(serialNumber.toLowerCase())
    );
  }

  if (mapSectionId) {
    filteredData = filteredData.filter((item) =>
      item.map_section_id.some((id) =>
        id.toLowerCase().includes(mapSectionId.toLowerCase())
      )
    );
  }

  if (voltageFilter !== "all") {
    filteredData = filteredData.filter(
      (item) => item.voltage && item.voltage === voltageFilter
    );
  }

  if (cycleFilter !== "all") {
    filteredData = filteredData.filter(
      (item) => item.Cycle && String(item.Cycle) === String(cycleFilter)
    );
  }

  if (rangeStartDate && rangeEndDate) {
    const start = new Date(rangeStartDate);
    const end = new Date(rangeEndDate);
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    if (dateField && dateField !== "all") {
      let fieldMap = {
        starting_date: "starting_date",
        next_maintenance_date: "next maintenance date",
      };
      let field = fieldMap[dateField];
      if (field) {
        filteredData = filteredData.filter((item) => {
          let value = item[field];
          if (!value) return false;
          let d = new Date(value);
          if (isNaN(d.getTime())) return false;
          d.setHours(0, 0, 0, 0);
          return d >= start && d <= end;
        });
      }
    } else if (dateField === "all") {
      let fields = ["starting_date", "next maintenance date"];
      filteredData = filteredData.filter((item) => {
        return fields.some((field) => {
          let value = item[field];
          if (!value) return false;
          let d = new Date(value);
          if (isNaN(d.getTime())) return false;
          d.setHours(0, 0, 0, 0);
          return d >= start && d <= end;
        });
      });
    }
  }

  if (filterApplied === "pending-maintenance") {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    filteredData = filteredData.filter((item) => {
      const nextDate = item["next maintenance date"]
        ? new Date(item["next maintenance date"])
        : null;
      if (!nextDate || isNaN(nextDate.getTime())) return false;
      nextDate.setHours(0, 0, 0, 0);
      return nextDate <= today;
    });
  }

  const requiredFields = [
    "Main line Section",
    "SINs in the section",
    "Line Length (km)",
    "Cycle",
    "voltage",
    "next maintenance date",
    "status",
    "serial_number",
    "starting_date",
    "complete_date",
    "map_section_id",
    "accumulated length",
  ];

  const exportData = filteredData.map((item) => {
    const result = {};
    requiredFields.forEach((field) => {
      if (field === "Cycle" && item.Cycle !== undefined) {
        result[field] = item.Cycle;
      } else if (field === "map_section_id" && Array.isArray(item[field])) {
        result[field] = item[field].join(", ");
      } else {
        result[field] = item[field];
      }
    });
    return result;
  });

  try {
    const parser = new Parser({ fields: requiredFields });
    const csv = parser.parse(exportData);
    res.header("Content-Type", "text/csv");
    res.attachment("maintenance_data.csv");
    res.send(csv);
  } catch (err) {
    res.status(500).send("Error generating CSV");
  }
});

// Update form route
app.get("/update", (req, res) => {
  const serialNumber = req.query.serialNumber;
  res.render("update_record", {
    record: data.find((item) => item.serial_number === serialNumber),
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
