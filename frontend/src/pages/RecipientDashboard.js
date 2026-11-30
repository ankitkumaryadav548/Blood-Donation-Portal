import React, { useState, useEffect, useContext, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { requestAPI } from '../utils/api';
import Alert from '../components/Alert';
import Loading from '../components/Loading';
import { Country, State, City } from 'country-state-city';
import '../styles/Dashboard.css';

const RecipientDashboard = () => {
  const { user } = useContext(AuthContext);
  const [userRequests, setUserRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    bloodGroupNeeded: '',
    hospitalName: '',
    country: 'IN',
    state: '',
    city: '',
    location: '',
    latitude: null,
    longitude: null,
    urgencyLevel: 'medium',
    unitsRequired: 1,
    description: '',
  });
  const [countries] = useState(Country.getAllCountries());
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [gettingGps, setGettingGps] = useState(false);

  useEffect(() => {
    if (formData.country) {
      setStates(State.getStatesOfCountry(formData.country));
    } else {
      setStates([]);
    }
    setFormData((prev) => ({ ...prev, state: '', city: '' }));
  }, [formData.country]);

  useEffect(() => {
    if (formData.country && formData.state) {
      setCities(City.getCitiesOfState(formData.country, formData.state));
    } else {
      setCities([]);
    }
    setFormData((prev) => ({ ...prev, city: '' }));
  }, [formData.country, formData.state]);
  const [fulfillmentData, setFulfillmentData] = useState({
    requestId: null,
    donorId: ''
  });

  const fetchUserRequests = useCallback(async () => {
    try {
      const response = await requestAPI.getUserRequests();
      setUserRequests(response.data.requests);
    } catch (error) {
      console.error('Failed to fetch requests:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUserRequests();
  }, [fetchUserRequests]);

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setAlert({ message: 'Geolocation is not supported by your browser.', type: 'error' });
      return;
    }
    setGettingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormData((prev) => ({
          ...prev,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }));
        setGettingGps(false);
        setAlert({ message: 'GPS coordinates attached for accurate distance matching!', type: 'success' });
      },
      () => {
        setGettingGps(false);
        setAlert({ message: 'Unable to get GPS location. City/State matching will be used.', type: 'error' });
      }
    );
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    try {
      const countryName = Country.getCountryByCode(formData.country)?.name || formData.country;
      const stateName =
        State.getStateByCodeAndCountry(formData.state, formData.country)?.name || formData.state;

      const submitData = {
        ...formData,
        country: countryName,
        state: stateName,
      };

      await requestAPI.createRequest(submitData);
      setAlert({ message: 'Blood request created successfully!', type: 'success' });
      setShowForm(false);
      setFormData({
        bloodGroupNeeded: '',
        hospitalName: '',
        country: 'IN',
        state: '',
        city: '',
        location: '',
        latitude: null,
        longitude: null,
        urgencyLevel: 'medium',
        unitsRequired: 1,
        description: '',
      });
      fetchUserRequests();
    } catch (error) {
      setAlert({
        message: error.response?.data?.message || 'Failed to create request',
        type: 'error',
      });
    }
  };

  const handleStatusUpdate = async (id, status, donorId = null) => {
    try {
      await requestAPI.updateRequestStatus(id, status, donorId);
      setAlert({ 
        message: status === 'fulfilled' 
          ? `Amazing! Request fulfilled. You earned 50 points! ${donorId ? 'Donor also rewarded.' : ''}` 
          : `Request marked as ${status}!`, 
        type: 'success' 
      });
      setFulfillmentData({ requestId: null, donorId: '' });
      fetchUserRequests();
    } catch (error) {
      setAlert({
        message: error.response?.data?.message || 'Failed to update request',
        type: 'error',
      });
    }
  };

  const handleDeleteRequest = async (id) => {
    if (window.confirm('Are you sure you want to delete this request?')) {
      try {
        await requestAPI.deleteRequest(id);
        setAlert({ message: 'Request deleted successfully!', type: 'success' });
        fetchUserRequests();
      } catch (error) {
        setAlert({
          message: error.response?.data?.message || 'Failed to delete request',
          type: 'error',
        });
      }
    }
  };

  if (loading) return <Loading />;

  return (
    <div className="dashboard">
      {alert && (
        <Alert
          message={alert.message}
          type={alert.type}
          onClose={() => setAlert(null)}
        />
      )}

      <div className="dashboard-header">
        <h1>Recipient Dashboard</h1>
        <p>Welcome, {user?.name}</p>
      </div>

      <div className="create-request-section">
        <h2>Create Blood Request</h2>
        {!showForm ? (
          <button onClick={() => setShowForm(true)} className="btn btn-primary">
            Create New Request
          </button>
        ) : (
          <form onSubmit={handleCreateRequest} className="request-form">
            <div className="form-group">
              <label>Blood Group Needed</label>
              <select
                name="bloodGroupNeeded"
                value={formData.bloodGroupNeeded}
                onChange={handleFormChange}
                required
              >
                <option value="">Select Blood Group</option>
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Hospital Name</label>
              <input
                type="text"
                name="hospitalName"
                value={formData.hospitalName}
                onChange={handleFormChange}
                required
                placeholder="Enter hospital name"
              />
            </div>

            <div className="form-group">
              <label>Country</label>
              <select name="country" value={formData.country} onChange={handleFormChange} required>
                <option value="">Select Country</option>
                {countries.map((c) => (
                  <option key={c.isoCode} value={c.isoCode}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>State</label>
              <select name="state" value={formData.state} onChange={handleFormChange} required disabled={!formData.country}>
                <option value="">Select State</option>
                {states.map((s) => (
                  <option key={s.isoCode} value={s.isoCode}>{s.name}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>City</label>
              <select name="city" value={formData.city} onChange={handleFormChange} required disabled={!formData.state}>
                <option value="">Select City</option>
                {cities.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Hospital / Area Address</label>
              <input
                type="text"
                name="location"
                value={formData.location}
                onChange={handleFormChange}
                required
                placeholder="e.g., Civil Hospital, Jalandhar"
              />
              <button
                type="button"
                onClick={handleDetectLocation}
                disabled={gettingGps}
                className="btn btn-secondary"
                style={{ marginTop: '8px', fontSize: '0.85rem' }}
              >
                {gettingGps
                  ? 'Detecting GPS...'
                  : formData.latitude
                  ? '📍 GPS Attached (Update)'
                  : '📍 Attach GPS for Distance % (Optional)'}
              </button>
            </div>

            <div className="form-group">
              <label>Urgency Level</label>
              <select
                name="urgencyLevel"
                value={formData.urgencyLevel}
                onChange={handleFormChange}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div className="form-group">
              <label>Units Required</label>
              <input
                type="number"
                name="unitsRequired"
                value={formData.unitsRequired}
                onChange={handleFormChange}
                min="1"
                required
              />
            </div>

            <div className="form-group">
              <label>Description (Optional)</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleFormChange}
                placeholder="Additional details"
                rows="3"
              ></textarea>
            </div>

            <button type="submit" className="btn btn-primary">
              Create Request
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn btn-secondary"
            >
              Cancel
            </button>
          </form>
        )}
      </div>

      <div className="requests-section">
        <h2>Your Blood Requests</h2>
        {userRequests.length === 0 ? (
          <p>You haven't created any blood requests yet.</p>
        ) : (
          <div className="requests-list">
            {userRequests.map((request) => (
              <div key={request._id} className="request-card">
                <div className="request-header">
                  <h3>{request.hospitalName}</h3>
                  <span className={`status status-${request.status}`}>
                    {request.status.toUpperCase()}
                  </span>
                </div>
                <p><strong>Blood Group:</strong> {request.bloodGroupNeeded}</p>
                <p><strong>Location:</strong> {request.location}</p>
                <p><strong>Units:</strong> {request.unitsRequired}</p>
                <p><strong>Urgency:</strong> {request.urgencyLevel.toUpperCase()}</p>
                <p><strong>Matched Donors:</strong> {request.matchedDonors?.length || 0}
                  {request.matchedDonors?.length > 0 && typeof request.matchedDonors[0]?.matchPercentage === 'number' && (
                    <span style={{ marginLeft: '8px', color: '#15803d', fontWeight: '700' }}>
                      (Top Match: {request.matchedDonors[0].matchPercentage}%)
                    </span>
                  )}
                </p>
                <div style={{ margin: '10px 0' }}>
                  <Link
                    to={`/requests/${request._id}`}
                    className="btn btn-primary"
                    style={{ display: 'inline-block', textDecoration: 'none' }}
                  >
                    🤝 View Matched Donors & Chat
                  </Link>
                </div>
                {request.status === 'pending' && (
                  <div className="card-actions">
                    {fulfillmentData.requestId === request._id ? (
                      <div className="fulfillment-form">
                        <label>Who helped you?</label>
                        <select 
                          value={fulfillmentData.donorId} 
                          onChange={(e) => setFulfillmentData({...fulfillmentData, donorId: e.target.value})}
                          className="donor-select"
                        >
                          <option value="">Select Donor (Optional)</option>
                          {request.matchedDonors?.map(donor => (
                            <option key={donor._id} value={donor._id}>
                              {donor.userId?.name || 'Matched Donor'}
                            </option>
                          ))}
                        </select>
                        <div className="btn-group-sm">
                          <button 
                            onClick={() => handleStatusUpdate(request._id, 'fulfilled', fulfillmentData.donorId)}
                            className="btn btn-success btn-sm"
                          >
                            Confirm & Get Points
                          </button>
                          <button 
                            onClick={() => setFulfillmentData({ requestId: null, donorId: '' })}
                            className="btn btn-secondary btn-sm"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={() => setFulfillmentData({ requestId: request._id, donorId: '' })}
                          className="btn btn-success"
                        >
                          Mark as Fulfilled
                        </button>
                        <button
                          onClick={() => handleDeleteRequest(request._id)}
                          className="btn btn-danger"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default RecipientDashboard;
