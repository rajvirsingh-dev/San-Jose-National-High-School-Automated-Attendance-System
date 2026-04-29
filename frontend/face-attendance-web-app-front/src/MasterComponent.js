import React, { useRef, useEffect, useState } from "react";
import axios from "axios";
import API_BASE_URL from "./API";

let videoRef;
let canvasRef;
let context;

function MasterComponent() {
  let [lastFrame, setLastFrame] = useState(null);
  const [showWebcam, setShowWebcam] = useState(true);
  const [showImg, setShowImg] = useState(false);

  function register_new_user_ok(text) {
    if (lastFrame) {
      const apiUrl = API_BASE_URL + "/register_new_user?text=" + text;
      console.log(typeof lastFrame);
      fetch(lastFrame)
        .then((response) => response.blob())
        .then((blob) => {
          const file = new File([blob], "webcam-frame.png", {
            type: "image/png",
          });
          const formData = new FormData();
          formData.append("file", file);

          axios
            .post(apiUrl, formData, {
              headers: {
                "Content-Type": "multipart/form-data",
              },
            })
            .then((response) => {
              console.log(response.data);
              if (response.data.registration_status == 200) {
                alert("User was registered successfully!");
              }
            })
            .catch((error) => {
              console.error("Error sending image to API:", error);
            });
        });
    }
  }

  async function downloadLogs() {
    try {
      const response = await axios.get(API_BASE_URL + "/get_attendance_logs", {
        responseType: "blob",
      });

      // Check if backend returned an error text instead of a file
      if (response.data.type === "text/plain" || response.data.size < 100) {
        const text = await response.data.text();
        alert("Server error: " + text);
        return;
      }

      const blob = new Blob([response.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "SF2_Attendance_Report.xlsx");
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Download failed:", error);
      alert("Failed to download SF2 report. Please check the server is running and try again.");
    }
  }

  function send_img_login() {
    if (videoRef.current && canvasRef.current) {
      context = canvasRef.current.getContext("2d");
      context.drawImage(videoRef.current, 0, 0, 400, 300);

      canvasRef.current.toBlob((blob) => {
        // setLastFrame(URL.createObjectURL(blob));

        // Your edition here

        const apiUrl = API_BASE_URL + "/login";
        const file = new File([blob], "webcam-frame.png", {
          type: "image/png",
        });
        const formData = new FormData();
        formData.append("file", file);

        axios
          .post(apiUrl, formData, {
            headers: {
              "Content-Type": "multipart/form-data",
            },
          })
          .then((response) => {
            console.log(response.data);
            if (response.data.match_status == true) {
              alert("Welcome back " + response.data.user + " !");
            } else {
              alert("Unknown user! Please try again or register new user!");
            }
          })
          .catch((error) => {
            console.error("Error sending image to API:", error);
          });
      });
    }
  }

  function send_img_logout() {
    if (videoRef.current && canvasRef.current) {
      context = canvasRef.current.getContext("2d");
      context.drawImage(videoRef.current, 0, 0, 400, 300);

      canvasRef.current.toBlob((blob) => {
        // setLastFrame(URL.createObjectURL(blob));

        // Your edition here

        const apiUrl = API_BASE_URL + "/logout";
        const file = new File([blob], "webcam-frame.png", {
          type: "image/png",
        });
        const formData = new FormData();
        formData.append("file", file);

        axios
          .post(apiUrl, formData, {
            headers: {
              "Content-Type": "multipart/form-data",
            },
          })
          .then((response) => {
            console.log(response.data);
            if (response.data.match_status == true) {
              alert("Goodbye " + response.data.user + " !");
            } else {
              alert("Unknown user! Please try again or register new user!");
            }
          })
          .catch((error) => {
            console.error("Error sending image to API:", error);
          });
      });
    }
  }
  return (
    <div style={{ width: "100%", height: "100vh", display: "flex", flexDirection: "column", alignItems: "center", overflow: "hidden" }}>
      <div style={{ width: "100%", backgroundColor: "rgba(0,0,0,0.5)", padding: "15px 30px", display: "flex", alignItems: "center", borderBottom: "3px solid #f1c40f", boxSizing: "border-box" }}>
        <div className="school-logo"></div>
        <h1 style={{ margin: 0, fontSize: "28px", color: "white", textShadow: "2px 2px 4px #000" }}>
          San Jose National High School <span style={{fontSize: "20px", color: "#f1c40f", fontWeight: "normal"}}>| Automated Attendance System</span>
        </h1>
      </div>
      <div className="master-component" style={{ marginTop: "30px" }}>
        {showWebcam ? (
          <Webcam lastFrame={lastFrame} setLastFrame={setLastFrame} />
        ) : (
          <img className="img" src={lastFrame} />
        )}
        <Buttons
          lastFrame={lastFrame}
          setLastFrame={setLastFrame}
          setShowWebcam={setShowWebcam}
          showWebcam={showWebcam}
          setShowImg={setShowImg}
          send_img_login={send_img_login}
          send_img_logout={send_img_logout}
          register_new_user_ok={register_new_user_ok}
          downloadLogs={downloadLogs}
        />
      </div>
    </div>
  );
}

function saveLastFrame(
  canvasRef,
  lastFrame,
  setLastFrame,
  setShowWebcam,
  showWebcam,
  setShowImg
) {
  requestAnimationFrame(() => {
    console.log(context);

    if (!showWebcam && lastFrame) {
      setShowImg(true);
    } else {
      setShowImg(false);
    }

    if (videoRef.current && canvasRef.current) {
      context = canvasRef.current.getContext("2d");
      context.drawImage(videoRef.current, 0, 0, 400, 300);

      canvasRef.current.toBlob((blob) => {
        setLastFrame(URL.createObjectURL(blob));
        // lastFrame = blob.slice(); // Your edition here
      });
      setShowWebcam(false);
      setShowImg(true);
    }
  }, [showWebcam]);
}

function Webcam({ lastFrame, setLastFrame }) {
  videoRef = useRef(null);
  canvasRef = useRef(null);
  const [isStreaming, setIsStreaming] = useState(false);

  useEffect(() => {
    const setupCamera = async () => {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      videoRef.current.srcObject = stream;
      setIsStreaming(true);
    };
    if (!isStreaming) {
      setupCamera();
    }
  }, [isStreaming]);

  useEffect(() => {
    if (isStreaming) {
      context = canvasRef.current.getContext("2d");
      context.drawImage(videoRef.current, 0, 0, 400, 300);

      requestAnimationFrame(() => {
        setTimeout(() => {
          context.drawImage(videoRef.current, 0, 0, 400, 300);

          canvasRef.current.toBlob((blob) => {
            setLastFrame(URL.createObjectURL(blob));
            lastFrame = blob.slice(); // Your edition here
          });
        }, 33);
      });
    }
  }, [isStreaming]);

  return (
    <div className="webcam">
      <canvas ref={canvasRef} width={400} height={300} />
      <video ref={videoRef} autoPlay playsInline />
    </div>
  );
}

function Buttons({
  lastFrame,
  setLastFrame,
  setShowWebcam,
  showWebcam,
  setShowImg,
  send_img_login,
  send_img_logout,
  register_new_user_ok,
  downloadLogs,
}) {
  const [isRegistering, setIsRegistering] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [showCalendar, setShowCalendar] = useState(false);
  const [suspendedDates, setSuspendedDates] = useState([]);
  const [suspendDateInput, setSuspendDateInput] = useState("");
  const [suspendReasonInput, setSuspendReasonInput] = useState("Class Suspension");

  const [startDateSetting, setStartDateSetting] = useState("");
  const [endDateSetting, setEndDateSetting] = useState("");

  const fetchSuspendedDates = async () => {
    try {
      const res = await axios.get(API_BASE_URL + "/get_suspended_dates");
      setSuspendedDates(res.data);
    } catch (e) { console.error(e); }
  };

  const fetchSettings = async () => {
    try {
      const res = await axios.get(API_BASE_URL + "/get_settings");
      if (res.data.start_date) setStartDateSetting(res.data.start_date);
      if (res.data.end_date) setEndDateSetting(res.data.end_date);
    } catch (e) { console.error(e); }
  };

  const updateSettings = async () => {
    await axios.post(API_BASE_URL + "/update_settings", {
      start_date: startDateSetting,
      end_date: endDateSetting
    });
    alert("School Year boundaries saved!");
  };

  const resetDatabase = async () => {
    if (window.confirm("Are you sure you want to reset all attendance logs and student names from the database? (Raw photos will be kept)")) {
      try {
        await axios.post(API_BASE_URL + "/reset_database");
        alert("Database successfully reset! The generated SF2 will now be clean.");
      } catch (e) {
        console.error(e);
        alert("Failed to reset database.");
      }
    }
  };

  const addSuspendedDate = async () => {
    if (!suspendDateInput) return;
    await axios.post(API_BASE_URL + "/suspend_date", {
      date: suspendDateInput,
      reason: suspendReasonInput
    });
    fetchSuspendedDates();
  };

  const removeSuspendedDate = async (dateStr) => {
    await axios.post(API_BASE_URL + "/unsuspend_date", { date: dateStr });
    fetchSuspendedDates();
  };
  
  const quickSuspendToday = async () => {
    const today = new Date();
    const offset = today.getTimezoneOffset();
    const localDate = new Date(today.getTime() - (offset*60*1000)).toISOString().split('T')[0];
    await axios.post(API_BASE_URL + "/suspend_date", {
      date: localDate,
      reason: "Class Suspension (Quick)"
    });
    fetchSuspendedDates();
    alert("Today has been marked as suspended!");
  };

  const [zIndexAdmin, setZIndexAdmin] = useState(1);
  const [zIndexRegistering, setZIndexRegistering] = useState(1);

  const changeZIndexAdmin = (newZIndex) => {
    setZIndexAdmin(newZIndex);
  };

  const changeZIndexRegistering = (newZIndex) => {
    setZIndexRegistering(newZIndex);
  };

  const [value, setValue] = useState("");

  const handleChange = (event) => {
    setValue(event.target.value);
  };

  const resetTextBox = () => {
    setValue("");
  };

  return (
    <div className="buttons-container">
      <div
        className={`${
          isRegistering ? "visible" : "hidden"
        } register-text-container`}
        style={{
          zIndex: zIndexRegistering,
        }}
      >
        <input
          className="register-text"
          type="text"
          placeholder="Enter user name"
          value={value}
          onChange={handleChange}
        />
      </div>
      <div
        className="register-ok-container"
        style={{
          zIndex: zIndexRegistering,
        }}
      >
        <button
          className={`${
            isRegistering ? "visible" : "hidden"
          } register-ok-button`}
          onClick={async () => {
            setIsAdmin(false);
            setIsRegistering(false);

            changeZIndexAdmin(1);
            changeZIndexRegistering(1);

            setShowWebcam(true);
            setShowImg(false);
            register_new_user_ok(value);
          }}
        ></button>
      </div>
      <div
        className="register-cancel-container"
        style={{
          zIndex: zIndexRegistering,
        }}
      >
        <button
          className={`${
            isRegistering ? "visible" : "hidden"
          } register-cancel-button`}
          onClick={async () => {
            setIsAdmin(false);
            setIsRegistering(false);

            changeZIndexAdmin(1);
            changeZIndexRegistering(1);

            setShowWebcam(true);
            setShowImg(false);
          }}
        ></button>
      </div>
      <div className="login-container" style={{top: "20px"}}>
        <button
          className={`${
            isAdmin || isRegistering ? "hidden" : "visible"
          } login-button`}
          style={{ height: "150px", backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center", backgroundColor: "transparent", border: "none", cursor: "pointer" }}
          onClick={async () => {
            // saveFrameToDisk(canvasRef, lastFrame, setLastFrame);
            // setIsRegistering(true);
            send_img_login();
          }}
        ></button>
        <div className={`${isAdmin || isRegistering ? "hidden" : "visible"}`} style={{textAlign: "center", color: "white", fontWeight: "bold", fontSize: "16px", textShadow: "2px 2px 4px #000"}}>Time In</div>
      </div>
      <div className="logout-container" style={{top: "220px"}}>
        <button
          className={`${
            isAdmin || isRegistering ? "hidden" : "visible"
          } logout-button`}
          style={{ height: "150px", backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center", backgroundColor: "transparent", border: "none", cursor: "pointer" }}
          onClick={() => {
            send_img_logout();
          }}
        ></button>
        <div className={`${isAdmin || isRegistering ? "hidden" : "visible"}`} style={{textAlign: "center", color: "white", fontWeight: "bold", fontSize: "16px", textShadow: "2px 2px 4px #000"}}>Time Out</div>
      </div>
      <div className="admin-container" style={{top: "420px"}}>
        <button
          className={`${
            isAdmin || isRegistering ? "hidden" : "visible"
          } admin-button`}
          style={{ height: "150px", backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center", backgroundColor: "transparent", border: "none", cursor: "pointer" }}
          onClick={() => {
            setIsAdmin(true);
            setIsRegistering(false);

            changeZIndexAdmin(3);
            changeZIndexRegistering(1);
          }}
        ></button>
        <div className={`${isAdmin || isRegistering ? "hidden" : "visible"}`} style={{textAlign: "center", color: "white", fontWeight: "bold", fontSize: "16px", textShadow: "2px 2px 4px #000"}}>Admin Panel</div>
      </div>
      <div
        className="register-container"
        style={{
          zIndex: zIndexAdmin,
          top: "20px"
        }}
      >
        <button
          className={`${isAdmin ? "visible" : "hidden"} register-button`}
          title="Register New Student"
          style={{ height: "150px", backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center", backgroundColor: "transparent", border: "none", cursor: "pointer" }}
          onClick={() => {
            setIsAdmin(false);
            setIsRegistering(true);

            changeZIndexAdmin(1);
            changeZIndexRegistering(3);

            saveLastFrame(
              canvasRef,
              lastFrame,
              setLastFrame,
              setShowWebcam,
              showWebcam,
              setShowImg
            );
            resetTextBox();

          }}
        ></button>
        <div className={`${isAdmin ? "visible" : "hidden"}`} style={{textAlign: "center", color: "white", fontWeight: "bold", fontSize: "16px", textShadow: "2px 2px 4px #000"}}>Register New User</div>
      </div>
      <div
        className="download-container"
        style={{
          zIndex: zIndexAdmin,
          top: "220px"
        }}
      >
        <button
          className={`${isAdmin ? "visible" : "hidden"} download-button`}
          title="Download SF2 Attendance Logs"
          style={{ height: "150px", backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center", backgroundColor: "transparent", border: "none", cursor: "pointer" }}
          onClick={() => {
            setIsAdmin(false);
            setIsRegistering(false);

            changeZIndexAdmin(1);
            changeZIndexRegistering(1);

            downloadLogs();
          }}
        ></button>
        <div className={`${isAdmin ? "visible" : "hidden"}`} style={{textAlign: "center", color: "white", fontWeight: "bold", fontSize: "16px", textShadow: "2px 2px 4px #000"}}>Download SF2</div>
      </div>
      <div
        className="goback-container"
        style={{
          zIndex: zIndexAdmin,
          top: "420px"
        }}
      >
        <button
          className={`${isAdmin ? "visible" : "hidden"} goback-button`}
          title="Go Back"
          style={{ height: "150px", backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center", backgroundColor: "transparent", border: "none", cursor: "pointer" }}
          onClick={() => {
            setIsAdmin(false);
            setIsRegistering(false);

            changeZIndexAdmin(1);
            changeZIndexRegistering(1);
          }}
        ></button>
        <div className={`${isAdmin ? "visible" : "hidden"}`} style={{textAlign: "center", color: "white", fontWeight: "bold", fontSize: "16px", textShadow: "2px 2px 4px #000"}}>Go Back</div>
      </div>

      {isAdmin && (
        <div className="admin-actions-container" style={{ position: "absolute", top: "240px", left: "260px", width: "230px", zIndex: 5, display: "flex", flexDirection: "column", gap: "15px", background: "rgba(0, 0, 0, 0.4)", backdropFilter: "blur(8px)", border: "4px solid #f1c40f", borderRadius: "16px", padding: "15px", boxShadow: "0 10px 40px rgba(0,0,0,0.6)", boxSizing: "border-box" }}>
          <button 
            onClick={() => { setShowCalendar(true); fetchSuspendedDates(); fetchSettings(); }} 
            style={{ padding: "15px", backgroundColor: "#007BFF", color: "white", borderRadius: "8px", border: "none", cursor: "pointer", fontWeight: "bold", boxShadow: "0 4px 6px rgba(0,0,0,0.3)" }}>
            📅 Manage Calendar
          </button>
          <button 
            onClick={quickSuspendToday} 
            style={{ padding: "15px", backgroundColor: "#DC3545", color: "white", borderRadius: "8px", border: "none", cursor: "pointer", fontWeight: "bold", boxShadow: "0 4px 6px rgba(0,0,0,0.3)" }}>
            🚨 Quick Suspend Today
          </button>
          <button 
            onClick={resetDatabase} 
            style={{ padding: "15px", backgroundColor: "#6c757d", color: "white", borderRadius: "8px", border: "none", cursor: "pointer", fontWeight: "bold", boxShadow: "0 4px 6px rgba(0,0,0,0.3)", marginTop: "10px" }}>
            🔄 Reset Database
          </button>
        </div>
      )}

      {showCalendar && (
        <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", backgroundColor: "rgba(0,0,0,0.8)", zIndex: 10, display: "flex", justifyContent: "center", alignItems: "center", color: "white" }}>
          <div style={{ backgroundColor: "#222", padding: 30, borderRadius: 12, width: "500px", boxShadow: "0 10px 25px rgba(0,0,0,0.5)" }}>
            <h2 style={{marginTop: 0, borderBottom: "2px solid #444", paddingBottom: "10px"}}>Manage Calendar Settings</h2>
            
            <div style={{ marginBottom: 25, backgroundColor: "#333", padding: "15px", borderRadius: "8px" }}>
              <h3 style={{marginTop: 0, fontSize: "16px", color: "#ccc"}}>School Year Boundaries</h3>
              <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                <div>
                  <label style={{fontSize: "12px", display: "block"}}>Start of Classes</label>
                  <input type="date" value={startDateSetting} onChange={e => setStartDateSetting(e.target.value)} style={{ padding: 5, width: "120px" }} />
                </div>
                <div>
                  <label style={{fontSize: "12px", display: "block"}}>End of Classes</label>
                  <input type="date" value={endDateSetting} onChange={e => setEndDateSetting(e.target.value)} style={{ padding: 5, width: "120px" }} />
                </div>
                <button onClick={updateSettings} style={{ padding: "5px 15px", cursor: "pointer", backgroundColor: "#007BFF", color: "white", border: "none", borderRadius: "4px", marginTop: "14px" }}>Save Boundaries</button>
              </div>
            </div>

            <h3 style={{fontSize: "16px", color: "#ccc"}}>Suspensions & Holidays</h3>
            <div style={{ marginBottom: 15, display: "flex", gap: "10px" }}>
              <input type="date" value={suspendDateInput} onChange={e => setSuspendDateInput(e.target.value)} style={{ padding: 5, flex: 1 }} />
              <select value={suspendReasonInput} onChange={e => setSuspendReasonInput(e.target.value)} style={{ padding: 5 }}>
                <option value="Class Suspension">Class Suspension</option>
                <option value="Holiday">Holiday</option>
              </select>
              <button onClick={addSuspendedDate} style={{ padding: "5px 15px", cursor: "pointer", backgroundColor: "#28A745", color: "white", border: "none", borderRadius: "4px" }}>Add</button>
            </div>

            <div style={{ maxHeight: 200, overflowY: "auto", marginBottom: 15, border: "1px solid #444", padding: "10px" }}>
              {suspendedDates.length === 0 ? <p style={{color: "#aaa"}}>No suspended dates recorded.</p> : (
                <table style={{ width: "100%", textAlign: "left", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #555" }}>
                      <th style={{paddingBottom: 5}}>Date</th>
                      <th style={{paddingBottom: 5}}>Reason</th>
                      <th style={{paddingBottom: 5}}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suspendedDates.map((item) => (
                      <tr key={item.date}>
                        <td style={{paddingTop: 5}}>{item.date}</td>
                        <td style={{paddingTop: 5}}>{item.reason}</td>
                        <td style={{paddingTop: 5}}><button onClick={() => removeSuspendedDate(item.date)} style={{ backgroundColor: "transparent", color: "red", border: "none", cursor: "pointer", fontWeight: "bold" }}>X</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <button onClick={() => setShowCalendar(false)} style={{ padding: "10px 20px", width: "100%", cursor: "pointer", backgroundColor: "#6c757d", color: "white", border: "none", borderRadius: "4px", fontWeight: "bold" }}>Close Calendar</button>
          </div>
        </div>
      )}

    </div>
  );
}
export default MasterComponent;
