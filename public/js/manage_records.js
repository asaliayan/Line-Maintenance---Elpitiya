
document.addEventListener("DOMContentLoaded", () => {
  const addForm = document.getElementById("add-record-form");
  const updateForms = document.querySelectorAll(".update-form");
  const deleteButtons = document.querySelectorAll(".delete-btn");
  const loading = document.querySelector(".loading");

  // Add Record Form Validation and Submission
  addForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const startDate = new Date(document.getElementById("startingDate").value);
    const nextMtnDate = new Date(document.getElementById("nextMaintenanceDate").value);
    const completeDate = document.getElementById("completeDate").value 
      ? new Date(document.getElementById("completeDate").value) : null;
    const lineLength = parseFloat(document.getElementById("lineLength").value);
    const accumulatedLength = parseFloat(document.getElementById("accumulatedLength").value);

    if (isNaN(startDate) || isNaN(nextMtnDate) || (completeDate && isNaN(completeDate))) {
      alert("Please enter valid dates!");
      return;
    }
    if (startDate > nextMtnDate) {
      alert("Starting date must be before next maintenance date!");
      return;
    }
    if (completeDate && completeDate < startDate) {
      alert("Complete date must be after starting date!");
      return;
    }
    if (lineLength < 0 || accumulatedLength < 0) {
      alert("Line length and accumulated length must be non-negative!");
      return;
    }

    loading.style.display = "block";
    fetch("/add-record", {
      method: "POST",
      body: new FormData(addForm),
    })
      .then(response => {
        if (response.ok) {
          alert("Record added successfully!");
          window.location.reload();
        } else {
          throw new Error("Failed to add record");
        }
      })
      .catch(error => {
        console.error("Error adding record:", error);
        alert("Error adding record: " + error.message);
      })
      .finally(() => {
        loading.style.display = "none";
      });
  });

  // Update Record Form Submission
  updateForms.forEach(form => {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const serialNumber = form.querySelector("input[name='serialNumber']").value;
      const nextMtnDate = new Date(form.querySelector(`#nextMaintenanceDate_${serialNumber}`).value);

      if (isNaN(nextMtnDate)) {
        alert("Please enter a valid next maintenance date!");
        return;
      }

      loading.style.display = "block";
      fetch("/update-record", {
        method: "POST",
        body: new FormData(form),
      })
        .then(response => {
          if (response.ok) {
            alert("Record updated successfully!");
            window.location.reload();
          } else {
            throw new Error("Failed to update record");
          }
        })
        .catch(error => {
          console.error("Error updating record:", error);
          alert("Error updating record: " + error.message);
        })
        .finally(() => {
          loading.style.display = "none";
        });
    });
  });

  // Delete Record Button
  deleteButtons.forEach(button => {
    button.addEventListener("click", () => {
      const serialNumber = button.getAttribute("data-id");
      if (confirm(`Are you sure you want to delete record ${serialNumber}?`)) {
        loading.style.display = "block";
        fetch("/delete-record", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ serialNumber })
        })
          .then(response => {
            if (response.ok) {
              alert("Record deleted successfully!");
              window.location.reload();
            } else {
              throw new Error("Failed to delete record");
            }
          })
          .catch(error => {
            console.error("Error deleting record:", error);
            alert("Error deleting record: " + error.message);
          })
          .finally(() => {
            loading.style.display = "none";
          });
      }
    });
  });
});
